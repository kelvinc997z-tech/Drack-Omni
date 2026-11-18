import "server-only";
import { newId, readDB, writeDB } from "./db";
import { affectedSkus, bundleOf, bundleStock, freezeComponents, mergeLines, physicalLines } from "./inventory/bundles";
import { refreshBundleCosts } from "./inventory/ledger";
import { adapters, MARKETPLACE_MODE } from "./marketplaces";
import type { RemoteOrder } from "./marketplaces/types";
import { makeRng, PLATFORM_FEE_RATE, randomBuyer, randomCourier } from "./seed";
import type { DB, Order, OrderStatus, StockMovement, SyncLog } from "./types";

// ---------------------------------------------------------------------------
// Stock math
// ---------------------------------------------------------------------------

export function stockOf(db: DB, sku: string) {
  const bundle = bundleOf(db, sku);
  if (bundle) return bundleStock(db, bundle);
  const rows = db.stock.filter((s) => s.sku === sku);
  const onHand = rows.reduce((a, r) => a + r.onHand, 0);
  const reserved = rows.reduce((a, r) => a + r.reserved, 0);
  return { onHand, reserved, available: Math.max(0, onHand - reserved) };
}

/** Quantity we advertise on marketplaces for a SKU. */
export function pushQty(db: DB, sku: string) {
  return Math.floor((stockOf(db, sku).available * db.settings.stockPushPercent) / 100);
}

function row(db: DB, sku: string, warehouseId: string) {
  let r = db.stock.find((s) => s.sku === sku && s.warehouseId === warehouseId);
  if (!r) {
    r = { sku, warehouseId, onHand: 0, reserved: 0 };
    db.stock.push(r);
  }
  return r;
}

function assertWarehouse(db: DB, warehouseId: string) {
  if (!db.warehouses.some((w) => w.id === warehouseId)) throw new Error(`Gudang "${warehouseId}" tidak ditemukan`);
}

function assertProduct(db: DB, sku: string) {
  if (!db.products.some((p) => p.sku === sku)) throw new Error(`SKU "${sku}" tidak ditemukan`);
  if (bundleOf(db, sku)) throw new Error(`${sku} adalah bundle; stoknya mengikuti komponen, ubah stok komponennya`);
}

function assertQty(qty: number, min: number) {
  if (!Number.isSafeInteger(qty) || qty < min) throw new Error("Jumlah tidak valid");
}

function move(db: DB, m: Omit<StockMovement, "id" | "at">) {
  db.movements.push({ id: newId("mv"), at: new Date().toISOString(), ...m });
}

function log(db: DB, entry: Omit<SyncLog, "id" | "at">) {
  db.syncLogs.push({ id: newId("log"), at: new Date().toISOString(), ...entry });
  if (db.syncLogs.length > 500) db.syncLogs.splice(0, db.syncLogs.length - 500);
}

/** Item SKUs plus the physical SKUs they touch (frozen bundle components included). */
function skusOf(order: Order, db?: DB) {
  const skus = order.items.map((i) => i.sku).filter((s): s is string => !!s);
  return db ? [...new Set([...skus, ...physicalLines(db, order.items).map((l) => l.sku)])] : skus;
}

/**
 * Move an order to a new status and apply the stock side effects:
 *  - paid (to_process / ready_to_ship): reserve stock
 *  - shipped / completed: deduct on-hand and release the reservation
 *  - cancelled before shipping: release the reservation
 * Returns the SKUs whose stock changed.
 */
export function setStatus(db: DB, order: Order, status: OrderStatus): string[] {
  const changed: string[] = [];
  const paid = status === "to_process" || status === "ready_to_ship";
  const out = status === "shipped" || status === "completed";

  // Bundle items act on their components (physicalLines); the composition is frozen on reserve.
  if ((paid || out) && !order.stockReserved && !order.stockDeducted) {
    freezeComponents(db, order);
    for (const it of physicalLines(db, order.items)) row(db, it.sku, order.warehouseId).reserved += it.qty;
    order.stockReserved = true;
    changed.push(...skusOf(order, db));
  }
  if (out && !order.stockDeducted) {
    for (const it of physicalLines(db, order.items)) {
      const r = row(db, it.sku, order.warehouseId);
      r.onHand -= it.qty;
      r.reserved = Math.max(0, r.reserved - it.qty);
      move(db, { sku: it.sku, warehouseId: order.warehouseId, delta: -it.qty, reason: "order_shipped", note: `Pesanan ${order.externalOrderId}${it.viaBundle ? ` (bundle ${it.viaBundle})` : ""}` });
    }
    order.stockReserved = false;
    order.stockDeducted = true;
    changed.push(...skusOf(order, db));
  }
  if (status === "cancelled" && order.stockReserved) {
    for (const it of physicalLines(db, order.items)) {
      const r = row(db, it.sku, order.warehouseId);
      r.reserved = Math.max(0, r.reserved - it.qty);
    }
    order.stockReserved = false;
    changed.push(...skusOf(order, db));
  }
  order.status = status;
  return changed;
}

// ---------------------------------------------------------------------------
// Stock sync to marketplaces
// ---------------------------------------------------------------------------

/**
 * Push current sellable quantity of the given SKUs to every mapped listing.
 * `force` ignores the per-store auto-sync switch (manual "Sinkron sekarang").
 */
export async function syncStock(skus?: string[], opts: { force?: boolean } = {}) {
  const db = readDB();
  const target = new Set(skus ? affectedSkus(db, skus) : db.products.map((p) => p.sku));
  const jobs = db.listings
    .filter((l) => l.sku && target.has(l.sku) && l.status === "active")
    .map((l) => ({ listing: l, store: db.stores.find((s) => s.id === l.storeId)! }))
    .filter(({ store }) => store && store.status === "connected" && (opts.force || store.autoSync));

  const results: { listingId: string; qty: number; ok: boolean; error?: string }[] = [];
  for (const { listing, store } of jobs) {
    const qty = pushQty(db, listing.sku!);
    if (!opts.force && listing.stock === qty) continue;
    try {
      if (MARKETPLACE_MODE === "live") await adapters[store.channel].updateStock(store, listing, qty);
      results.push({ listingId: listing.id, qty, ok: true });
    } catch (e) {
      results.push({ listingId: listing.id, qty, ok: false, error: (e as Error).message });
    }
  }

  writeDB((db) => {
    const now = new Date().toISOString();
    for (const r of results) {
      const l = db.listings.find((x) => x.id === r.listingId);
      if (l && r.ok) {
        l.stock = r.qty;
        l.lastSyncedAt = now;
      }
    }
    const byStore = new Map<string, { ok: number; fail: string[] }>();
    for (const r of results) {
      const l = db.listings.find((x) => x.id === r.listingId)!;
      const s = byStore.get(l.storeId) ?? { ok: 0, fail: [] };
      if (r.ok) s.ok++;
      else s.fail.push(`${l.title}: ${r.error}`);
      byStore.set(l.storeId, s);
    }
    for (const [storeId, s] of byStore) {
      log(db, { storeId, kind: "stock", ok: s.fail.length === 0, message: `Stok ${s.ok} listing diperbarui${s.fail.length ? `, ${s.fail.length} gagal (${s.fail[0]})` : ""}` });
    }
  });
  return results;
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

/** Pull new/updated orders from marketplaces (or simulate them in demo mode). */
export async function pullOrders(storeId?: string) {
  const db = readDB();
  const stores = db.stores.filter((s) => s.status === "connected" && (!storeId || s.id === storeId));
  const fetched: { storeId: string; orders: RemoteOrder[]; error?: string }[] = [];
  const budget = MARKETPLACE_MODE === "live" ? new Map<string, number>() : demoBudget(db);

  for (const store of stores) {
    try {
      if (MARKETPLACE_MODE === "live") {
        const since = store.lastSyncAt ? new Date(new Date(store.lastSyncAt).getTime() - 10 * 60 * 1000) : new Date(Date.now() - 3 * 86400 * 1000);
        fetched.push({ storeId: store.id, orders: await adapters[store.channel].fetchOrders(store, since) });
      } else {
        fetched.push({ storeId: store.id, orders: simulateOrders(db, store.id, budget) });
      }
    } catch (e) {
      fetched.push({ storeId: store.id, orders: [], error: (e as Error).message });
    }
  }

  const changedSkus = writeDB((db) => {
    const changed = new Set<string>();
    for (const f of fetched) {
      const store = db.stores.find((s) => s.id === f.storeId)!;
      if (f.error) {
        log(db, { storeId: store.id, kind: "orders", ok: false, message: `Gagal tarik pesanan: ${f.error}` });
        continue;
      }
      let created = 0, updated = 0;
      for (const ro of f.orders) {
        const existing = db.orders.find((o) => o.storeId === store.id && o.externalOrderId === ro.externalOrderId);
        if (existing) {
          if (existing.status !== ro.status) {
            setStatus(db, existing, ro.status).forEach((s) => changed.add(s));
            if (ro.trackingNo) existing.trackingNo = ro.trackingNo;
            updated++;
          }
          continue;
        }
        const order: Order = {
          ...ro,
          id: newId("od"),
          storeId: store.id,
          platformFee: ro.platformFee || Math.round(ro.subtotal * PLATFORM_FEE_RATE[store.channel]),
          warehouseId: db.settings.defaultWarehouseId,
          status: "unpaid",
          stockReserved: false,
          stockDeducted: false,
          items: ro.items.map((i) => {
            const listing = db.listings.find((l) => l.storeId === store.id && l.externalItemId === i.externalItemId);
            return { listingId: listing?.id ?? "", sku: listing?.sku ?? null, name: i.name, qty: i.qty, price: i.price };
          }),
        };
        db.orders.push(order);
        setStatus(db, order, ro.status).forEach((s) => changed.add(s));
        created++;
      }
      store.lastSyncAt = new Date().toISOString();
      log(db, { storeId: store.id, kind: "orders", ok: true, message: `${created} pesanan baru, ${updated} diperbarui` });
    }
    return [...changed];
  });

  if (changedSkus.length) await syncStock(changedSkus);
  return fetched.reduce((a, f) => a + f.orders.length, 0);
}

/**
 * Units the demo marketplaces may still sell: per listing SKU what is advertised (`adv:`),
 * and per physical SKU what is free in the default warehouse where new orders are
 * reserved (`free:`), both minus open unpaid orders. Bundles draw on their components.
 */
function demoBudget(db: DB) {
  const wh = db.settings.defaultWarehouseId;
  const budget = new Map<string, number>();
  for (const p of db.products) {
    budget.set(`adv:${p.sku}`, pushQty(db, p.sku));
    if (bundleOf(db, p.sku)) continue;
    const r = db.stock.find((s) => s.sku === p.sku && s.warehouseId === wh);
    budget.set(`free:${p.sku}`, r ? r.onHand - r.reserved : 0);
  }
  for (const o of db.orders) {
    if (o.status !== "unpaid" || o.warehouseId !== wh) continue;
    for (const it of o.items) if (it.sku) budget.set(`adv:${it.sku}`, (budget.get(`adv:${it.sku}`) ?? 0) - it.qty);
    for (const it of physicalLines(db, o.items)) budget.set(`free:${it.sku}`, (budget.get(`free:${it.sku}`) ?? 0) - it.qty);
  }
  return budget;
}

function sellable(db: DB, budget: Map<string, number>, sku: string) {
  let n = budget.get(`adv:${sku}`) ?? 0;
  for (const c of physicalLines(db, [{ sku, qty: 1 }])) n = Math.min(n, Math.floor((budget.get(`free:${c.sku}`) ?? 0) / c.qty));
  return n;
}

function consume(db: DB, budget: Map<string, number>, sku: string, qty: number) {
  budget.set(`adv:${sku}`, (budget.get(`adv:${sku}`) ?? 0) - qty);
  for (const c of physicalLines(db, [{ sku, qty }])) budget.set(`free:${c.sku}`, (budget.get(`free:${c.sku}`) ?? 0) - c.qty);
}

function simulateOrders(db: DB, storeId: string, budget: Map<string, number>): RemoteOrder[] {
  const rnd = makeRng(Date.now() + storeId.length * 7919);
  const store = db.stores.find((s) => s.id === storeId)!;
  const pool = db.listings.filter((l) => l.storeId === storeId && l.sku && l.status === "active" && sellable(db, budget, l.sku) > 0);
  if (!pool.length) return [];
  const n = 1 + Math.floor(rnd() * 3);
  const out: RemoteOrder[] = [];
  for (let k = 0; k < n; k++) {
    const l = pool[Math.floor(rnd() * pool.length)];
    const left = sellable(db, budget, l.sku!);
    const qty = Math.min(rnd() < 0.8 ? 1 : 2, left);
    if (qty <= 0) continue;
    consume(db, budget, l.sku!, qty);
    const subtotal = l.price * qty;
    const shippingFee = 9000 + Math.floor(rnd() * 4) * 3000;
    const prefix = store.channel === "shopee" ? "2611" : store.channel === "tiktok" ? "5779" : "INV/2611/";
    out.push({
      externalOrderId: `${prefix}${Date.now().toString().slice(-8)}${k}`,
      createdAt: new Date().toISOString(),
      ...randomBuyer(rnd),
      items: [{ externalItemId: l.externalItemId, name: l.title, qty, price: l.price }],
      subtotal,
      shippingFee,
      platformFee: 0,
      total: subtotal + shippingFee,
      status: rnd() < 0.15 ? "unpaid" : "to_process",
      courier: randomCourier(rnd, store.channel),
      trackingNo: null,
    });
  }
  return out;
}

/** Arrange shipment (to_process → ready_to_ship) and obtain the tracking number. */
export async function processOrders(ids: string[]) {
  const db = readDB();
  const targets = db.orders.filter((o) => ids.includes(o.id) && o.status === "to_process");
  const results: { id: string; trackingNo: string | null; error?: string }[] = [];
  for (const o of targets) {
    // Manual orders (storeId "manual") have no marketplace store: the ERP issues the tracking number.
    const store = db.stores.find((s) => s.id === o.storeId);
    try {
      const r = MARKETPLACE_MODE === "live" && store
        ? await adapters[store.channel].shipOrder(store, o)
        : { trackingNo: `${o.courier.split(" ")[0].toUpperCase().slice(0, 3)}${Date.now().toString().slice(-9)}${results.length}` };
      results.push({ id: o.id, trackingNo: r.trackingNo });
    } catch (e) {
      results.push({ id: o.id, trackingNo: null, error: (e as Error).message });
    }
  }
  writeDB((db) => {
    for (const r of results) {
      const o = db.orders.find((x) => x.id === r.id);
      // The order may have been cancelled, shipped or deleted while the marketplace call ran.
      if (!o || o.status !== "to_process") continue;
      if (r.error) {
        log(db, { storeId: o.storeId, kind: "orders", ok: false, message: `Gagal atur pengiriman ${o.externalOrderId}: ${r.error}` });
        continue;
      }
      o.trackingNo = r.trackingNo;
      setStatus(db, o, "ready_to_ship");
    }
  });
  return results;
}

/** Manual status change (e.g. courier picked up, buyer confirmed, cancel). */
export async function changeOrderStatus(ids: string[], status: OrderStatus) {
  const allowed: Record<OrderStatus, OrderStatus[]> = {
    unpaid: [],
    to_process: ["unpaid"],
    ready_to_ship: [],
    shipped: ["ready_to_ship"],
    completed: ["shipped"],
    cancelled: ["unpaid", "to_process", "ready_to_ship"],
  };
  const changed = writeDB((db) => {
    const skus = new Set<string>();
    for (const o of db.orders) {
      if (!ids.includes(o.id) || !allowed[status].includes(o.status)) continue;
      setStatus(db, o, status).forEach((s) => skus.add(s));
    }
    return [...skus];
  });
  if (changed.length) await syncStock(changed);
}

export function setOrderWarehouse(id: string, warehouseId: string) {
  writeDB((db) => {
    const o = db.orders.find((x) => x.id === id);
    if (!o || o.stockDeducted) return;
    assertWarehouse(db, warehouseId);
    if (o.stockReserved && warehouseId !== o.warehouseId) {
      const lines = physicalLines(db, o.items);
      for (const [sku, qty] of mergeLines(lines)) {
        const t = db.stock.find((s) => s.sku === sku && s.warehouseId === warehouseId);
        if (!t || t.onHand - t.reserved < qty) throw new Error(`Stok ${sku} di gudang tujuan tidak cukup`);
      }
      for (const it of lines) {
        row(db, it.sku, o.warehouseId).reserved -= it.qty;
        row(db, it.sku, warehouseId).reserved += it.qty;
      }
    }
    o.warehouseId = warehouseId;
  });
}

// ---------------------------------------------------------------------------
// Inventory
// ---------------------------------------------------------------------------

export async function adjustStock(input: { sku: string; warehouseId: string; mode: "in" | "out" | "set"; qty: number; note: string }) {
  writeDB((db) => {
    assertProduct(db, input.sku);
    assertWarehouse(db, input.warehouseId);
    assertQty(input.qty, 0);
    const r = row(db, input.sku, input.warehouseId);
    let delta = input.qty;
    if (input.mode === "out") delta = -input.qty;
    if (input.mode === "set") delta = input.qty - r.onHand;
    if (r.onHand + delta < r.reserved) throw new Error(`Stok fisik tidak boleh di bawah stok yang sudah dipesan (${r.reserved})`);
    r.onHand += delta;
    move(db, {
      sku: input.sku,
      warehouseId: input.warehouseId,
      delta,
      reason: input.mode === "in" ? "adjust_in" : input.mode === "out" ? "adjust_out" : "opname",
      note: input.note || (input.mode === "set" ? "Stock opname" : "Penyesuaian manual"),
    });
  });
  await syncStock([input.sku]);
}

export async function transferStock(input: { sku: string; from: string; to: string; qty: number }) {
  writeDB((db) => {
    assertProduct(db, input.sku);
    assertWarehouse(db, input.from);
    assertWarehouse(db, input.to);
    assertQty(input.qty, 1);
    const a = row(db, input.sku, input.from);
    if (a.onHand - a.reserved < input.qty) throw new Error("Stok tersedia di gudang asal tidak cukup");
    a.onHand -= input.qty;
    row(db, input.sku, input.to).onHand += input.qty;
    move(db, { sku: input.sku, warehouseId: input.from, delta: -input.qty, reason: "transfer", note: `Transfer ke ${input.to}` });
    move(db, { sku: input.sku, warehouseId: input.to, delta: input.qty, reason: "transfer", note: `Transfer dari ${input.from}` });
  });
  // Total available is unchanged by a transfer; nothing to push.
}

// ---------------------------------------------------------------------------
// Products & listings
// ---------------------------------------------------------------------------

export function upsertProduct(p: { sku: string; name: string; category: string; cost: number; price: number; weightGram: number; emoji: string }, isNew: boolean) {
  writeDB((db) => {
    const existing = db.products.find((x) => x.sku === p.sku);
    if (isNew) {
      if (existing) throw new Error(`SKU ${p.sku} sudah ada`);
      db.products.push({ ...p, createdAt: new Date().toISOString() });
      for (const w of db.warehouses) row(db, p.sku, w.id);
    } else {
      if (!existing) throw new Error(`SKU ${p.sku} tidak ditemukan`);
      Object.assign(existing, p);
    }
    // A component's new HPP flows into its bundles; a bundle's own HPP always follows its components.
    refreshBundleCosts(db);
  });
}

export async function mapListing(listingId: string, sku: string | null) {
  writeDB((db) => {
    const l = db.listings.find((x) => x.id === listingId);
    if (!l) throw new Error("Listing tidak ditemukan");
    l.sku = sku;
    log(db, { storeId: l.storeId, kind: "listing", ok: true, message: sku ? `"${l.title}" di-mapping ke ${sku}` : `Mapping "${l.title}" dilepas` });
  });
  if (sku) await syncStock([sku]);
}

/** Copy a listing to another store (demo mode creates it locally). */
export async function copyListing(listingId: string, targetStoreId: string) {
  if (MARKETPLACE_MODE === "live") {
    // Creating products needs category/attribute mapping per marketplace; not implemented in the MVP.
    throw new Error("Salin listing ke marketplace asli belum didukung di MVP ini (butuh mapping kategori & atribut).");
  }
  const sku = writeDB((db) => {
    const src = db.listings.find((x) => x.id === listingId);
    const target = db.stores.find((s) => s.id === targetStoreId);
    if (!src || !target) throw new Error("Listing atau toko tujuan tidak ditemukan");
    if (src.sku && db.listings.some((l) => l.storeId === targetStoreId && l.sku === src.sku)) {
      throw new Error(`SKU ${src.sku} sudah punya listing di ${target.name}`);
    }
    db.listings.push({
      ...src,
      id: newId("ls"),
      storeId: targetStoreId,
      externalItemId: String(Date.now()).slice(-10),
      stock: 0,
      lastSyncedAt: null,
    });
    log(db, { storeId: targetStoreId, kind: "listing", ok: true, message: `Listing "${src.title}" disalin` });
    return src.sku;
  });
  if (sku) await syncStock([sku]);
}

export function setListingStatus(listingId: string, status: "active" | "inactive") {
  writeDB((db) => {
    const l = db.listings.find((x) => x.id === listingId);
    if (l) l.status = status;
  });
}

// ---------------------------------------------------------------------------
// Stores
// ---------------------------------------------------------------------------

export function addDemoStore(input: { channel: "shopee" | "tiktok" | "tokopedia"; name: string }) {
  writeDB((db) => {
    const id = newId("st");
    db.stores.push({ id, channel: input.channel, name: input.name, externalShopId: String(Math.floor(Math.random() * 1e9)), status: "connected", autoSync: true, lastSyncAt: null });
    log(db, { storeId: id, kind: "store", ok: true, message: "Toko terhubung (demo)" });
  });
}

export async function setAutoSync(storeId: string, on: boolean) {
  writeDB((db) => {
    const s = db.stores.find((x) => x.id === storeId);
    if (s) s.autoSync = on;
  });
  // Listings went stale while auto-sync was off; catch them up.
  if (on) await syncStock();
}

export function removeStore(storeId: string) {
  writeDB((db) => {
    db.stores = db.stores.filter((s) => s.id !== storeId);
    db.listings = db.listings.filter((l) => l.storeId !== storeId);
  });
}

export async function updateSettings(s: Partial<DB["settings"]>) {
  const before = readDB().settings.stockPushPercent;
  writeDB((db) => {
    if (s.defaultWarehouseId !== undefined) assertWarehouse(db, s.defaultWarehouseId);
    Object.assign(db.settings, s);
  });
  // A new buffer changes the advertised quantity of every listing.
  if (readDB().settings.stockPushPercent !== before) await syncStock();
}

export function addLiveStore(input: { channel: "shopee" | "tiktok" | "tokopedia"; externalShopId: string; accessToken: string; refreshToken: string; expiresIn: number }) {
  writeDB((db) => {
    const existing = db.stores.find((s) => s.channel === input.channel && s.externalShopId === input.externalShopId);
    const tokenExpiresAt = new Date(Date.now() + input.expiresIn * 1000).toISOString();
    if (existing) {
      Object.assign(existing, { accessToken: input.accessToken, refreshToken: input.refreshToken, tokenExpiresAt, status: "connected" });
      log(db, { storeId: existing.id, kind: "store", ok: true, message: "Token toko diperbarui" });
      return;
    }
    const id = newId("st");
    db.stores.push({ id, channel: input.channel, name: `${input.channel} ${input.externalShopId}`, externalShopId: input.externalShopId, status: "connected", autoSync: true, lastSyncAt: null, accessToken: input.accessToken, refreshToken: input.refreshToken, tokenExpiresAt });
    log(db, { storeId: id, kind: "store", ok: true, message: "Toko terhubung via OAuth" });
  });
}
