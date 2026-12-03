import "server-only";
import { newId, readDB, writeDB } from "./db";
import { affectedSkus, bundleOf, bundleStock, freezeComponents, mergeLines, physicalLines } from "./inventory/bundles";
import { refreshBundleCosts } from "./inventory/ledger";
import { cancelDropshipLines, queueDropshipLines } from "./inventory/dropship";
import { expiredQty, isTracked, planLotAdjust, shipLots, transferLots } from "./inventory/lots";
import { wipeAdvancedDemo } from "./inventory/seed-advanced";
import { adapters, channelReady, KEY_OWNER, MARKETPLACE_MODE } from "./marketplaces";
import { MarketplaceError, type AuthResult, type RemoteListing, type RemoteOrder, type RemoteOrderItem } from "./marketplaces/types";
import { buildSeed, makeRng, PLATFORM_FEE_RATE, randomBuyer, randomCourier } from "./seed";
import { loadTenants, setTenantLiveStores } from "./auth/tenants";
import { afterCommit, loadSnapshot, mutate, withScope } from "./store/snapshot";
import { currentTenant, DEMO_TENANT, withTenant, type Tenant } from "./tenant";
import { wipeTeamDemo } from "./team/seed";
import { decryptToken, encryptToken } from "./token-crypto";
import type { Channel, DB, Listing, Order, OrderStatus, StockMovement, Store, SyncLog } from "./types";

// ---------------------------------------------------------------------------
// Stock math
// ---------------------------------------------------------------------------

export function stockOf(db: DB, sku: string) {
  const bundle = bundleOf(db, sku);
  if (bundle) return bundleStock(db, bundle);
  const rows = db.stock.filter((s) => s.sku === sku);
  const onHand = rows.reduce((a, r) => a + r.onHand, 0);
  const reserved = rows.reduce((a, r) => a + r.reserved, 0);
  // Expired lots are on hand but not sellable (lib/inventory/lots.ts); 0 for untracked SKUs.
  return { onHand, reserved, available: Math.max(0, onHand - reserved - expiredQty(db, sku)) };
}

/** Quantity we advertise on marketplaces for a SKU. Dropship SKUs advertise the quantity set for the supplier. */
export function pushQty(db: DB, sku: string) {
  const dropship = db.products.find((p) => p.sku === sku)?.dropship;
  if (dropship) return Math.max(0, dropship.qty);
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

/**
 * Whether the sync may talk to this store. Demo mode: every connected store (simulated). Live mode: only
 * stores connected through OAuth (they have a token) whose channel has its API keys; demo stores left in
 * the data and channels without keys are skipped silently.
 */
export function syncable(store: Store) {
  if (store.status !== "connected") return false;
  return MARKETPLACE_MODE !== "live" || (!!store.accessToken && channelReady(store.channel));
}

export const syncableStores = (db: DB) => db.stores.filter(syncable);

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
    // Dropship lines (skipped by physicalLines) go to a draft dropship PO for their supplier instead.
    queueDropshipLines(db, order);
    changed.push(...skusOf(order, db));
  }
  if (out && !order.stockDeducted) {
    for (const it of physicalLines(db, order.items)) {
      const r = row(db, it.sku, order.warehouseId);
      r.onHand -= it.qty;
      r.reserved = Math.max(0, r.reserved - it.qty);
      const lots = shipLots(db, order, it.sku, it.qty);
      move(db, { sku: it.sku, warehouseId: order.warehouseId, delta: -it.qty, reason: "order_shipped", note: `Pesanan ${order.externalOrderId}${it.viaBundle ? ` (bundle ${it.viaBundle})` : ""}${lots ? `, ${lots}` : ""}`, ...(lots ? { lotNo: lots.slice(4) } : {}) });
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
  if (status === "cancelled") cancelDropshipLines(db, order);
  order.status = status;
  return changed;
}

// ---------------------------------------------------------------------------
// Stock sync to marketplaces
// ---------------------------------------------------------------------------

/**
 * Push current sellable quantity of the given SKUs to every mapped listing.
 * `force` ignores the per-store auto-sync switch (manual "Sinkron sekarang").
 *
 * Live mode: marketplace calls run outside mutate(). Called from inside a mutation (a stock change on D1),
 * the push is queued until the mutation is saved and [] is returned. Results are applied in a short mutate().
 */
export async function syncStock(skus?: string[], opts: { force?: boolean } = {}) {
  if (MARKETPLACE_MODE === "live" && afterCommit(() => syncStock(skus, opts))) return [];
  await loadSnapshot();
  const db = readDB();
  const target = new Set(skus ? affectedSkus(db, skus) : db.products.map((p) => p.sku));
  const jobs = db.listings
    .filter((l) => l.sku && target.has(l.sku) && l.status === "active")
    .map((l) => ({ listing: l, store: db.stores.find((s) => s.id === l.storeId)! }))
    .filter(({ store }) => store && syncable(store) && (opts.force || store.autoSync));

  const results: { listingId: string; qty: number; ok: boolean; error?: string }[] = [];
  const live = new Map<string, Promise<Store>>();
  for (const { listing, store } of jobs) {
    const qty = pushQty(db, listing.sku!);
    if (!opts.force && listing.stock === qty) continue;
    try {
      if (MARKETPLACE_MODE === "live") {
        if (!live.has(store.id)) live.set(store.id, liveStore(store.id));
        await adapters[store.channel].updateStock(await live.get(store.id)!, listing, qty);
      }
      results.push({ listingId: listing.id, qty, ok: true });
    } catch (e) {
      results.push({ listingId: listing.id, qty, ok: false, error: (e as Error).message });
    }
  }
  if (!results.length) return results;

  await mutate(() =>
    writeDB((db) => {
      const now = new Date().toISOString();
      const byStore = new Map<string, { ok: number; fail: string[] }>();
      for (const r of results) {
        // The listing may have been removed (store disconnected) while the marketplace calls ran.
        const l = db.listings.find((x) => x.id === r.listingId);
        if (!l) continue;
        if (r.ok) {
          l.stock = r.qty;
          l.lastSyncedAt = now;
        }
        const s = byStore.get(l.storeId) ?? { ok: 0, fail: [] };
        if (r.ok) s.ok++;
        else s.fail.push(`${l.title}: ${r.error}`);
        byStore.set(l.storeId, s);
      }
      for (const [storeId, s] of byStore) {
        log(db, { storeId, kind: "stock", ok: s.fail.length === 0, message: `Stok ${s.ok} listing diperbarui${s.fail.length ? `, ${s.fail.length} gagal (${s.fail[0]})` : ""}` });
      }
    }),
  );
  return results;
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

type Fetched = { storeId: string; orders: RemoteOrder[]; error?: string; cursor?: string };

/**
 * Pull new/updated orders from marketplaces (or simulate them in demo mode).
 * The marketplace calls run first, outside mutate(); the results are applied in one short mutate(),
 * so a version conflict re-applies them without calling the APIs again, and one failing store does
 * not lose the orders of the others.
 */
export async function pullOrders(storeId?: string) {
  await loadSnapshot();
  const db = readDB();
  const live = MARKETPLACE_MODE === "live";
  const stores = syncableStores(db).filter((s) => !storeId || s.id === storeId);
  const fetched: Fetched[] = [];
  const budget = live ? new Map<string, number>() : demoBudget(db);

  for (const store of stores) {
    try {
      if (live) {
        const startedAt = new Date();
        const s = await liveStore(store.id);
        const since = store.lastSyncAt ? new Date(new Date(store.lastSyncAt).getTime() - 10 * 60 * 1000) : new Date(Date.now() - 3 * 86400 * 1000);
        const orders = await adapters[store.channel].fetchOrders(s, since);
        fetched.push({ storeId: store.id, orders, cursor: syncCursor(orders, store.lastSyncAt, startedAt) });
      } else {
        fetched.push({ storeId: store.id, orders: simulateOrders(db, store.id, budget) });
      }
    } catch (e) {
      fetched.push({ storeId: store.id, orders: [], error: (e as Error).message });
    }
  }

  const changedSkus = await mutate(() => writeDB((db) => applyOrders(db, fetched)));
  if (live) await fillTrackingNumbers(stores.map((s) => s.id));
  if (changedSkus.length) await syncStock(changedSkus);
  return fetched.reduce((a, f) => a + f.orders.length, 0);
}

/**
 * Next sync cursor: the newest update_time actually received (never moving backwards), or the time the
 * fetch started when nothing came back. The next pull starts 10 minutes before it.
 */
export function syncCursor(orders: RemoteOrder[], previous: string | null, startedAt: Date) {
  const times = orders.map((o) => (o.updatedAt ? Date.parse(o.updatedAt) : NaN)).filter(Number.isFinite);
  if (!times.length) return startedAt.toISOString();
  return new Date(Math.max(...times, previous ? Date.parse(previous) || 0 : 0)).toISOString();
}

/** The listing of an order line: same variant (item + model / product + SKU), else the item-level listing. */
export function matchListing(db: DB, storeId: string, item: Pick<RemoteOrderItem, "externalItemId" | "externalModelId">): Listing | undefined {
  const same = db.listings.filter((l) => l.storeId === storeId && l.externalItemId === item.externalItemId);
  if (item.externalModelId) return same.find((l) => l.externalModelId === item.externalModelId) ?? same.find((l) => !l.externalModelId);
  return same.find((l) => !l.externalModelId) ?? (same.length === 1 ? same[0] : undefined);
}

function applyOrders(db: DB, fetched: Fetched[]) {
  const changed = new Set<string>();
  for (const f of fetched) {
    // The store may have been removed while the marketplace calls ran.
    const store = db.stores.find((s) => s.id === f.storeId);
    if (!store) continue;
    if (f.error) {
      log(db, { storeId: store.id, kind: "orders", ok: false, message: `Gagal tarik pesanan: ${f.error}` });
      continue;
    }
    let created = 0, updated = 0;
    const unknown = new Map<string, number>();
    for (const ro of f.orders) {
      if (ro.unknownStatus) unknown.set(ro.unknownStatus, (unknown.get(ro.unknownStatus) ?? 0) + 1);
      const existing = db.orders.find((o) => o.storeId === store.id && o.externalOrderId === ro.externalOrderId);
      if (existing) {
        let touched = false;
        // status null: a pending cancellation (keeps the reservation) or an unknown status (left as it is).
        if (ro.status && existing.status !== ro.status) {
          setStatus(db, existing, ro.status).forEach((s) => changed.add(s));
          touched = true;
        }
        if (ro.trackingNo && ro.trackingNo !== existing.trackingNo) {
          existing.trackingNo = ro.trackingNo;
          touched = true;
        }
        if (touched) updated++;
        continue;
      }
      const { unknownStatus, updatedAt, status, ...data } = ro;
      void updatedAt;
      const order: Order = {
        ...data,
        id: newId("od"),
        storeId: store.id,
        platformFee: ro.platformFee || Math.round(ro.subtotal * PLATFORM_FEE_RATE[store.channel]),
        warehouseId: db.settings.defaultWarehouseId,
        status: "unpaid",
        stockReserved: false,
        stockDeducted: false,
        items: ro.items.map((i) => {
          const listing = matchListing(db, store.id, i);
          return { listingId: listing?.id ?? "", sku: listing?.sku ?? null, name: i.name, qty: i.qty, price: i.price };
        }),
      };
      db.orders.push(order);
      // A new order in a pending cancellation is paid: reserve it. An unknown status reserves nothing.
      setStatus(db, order, status ?? (unknownStatus ? "unpaid" : "to_process")).forEach((s) => changed.add(s));
      created++;
    }
    store.lastSyncAt = f.cursor ?? new Date().toISOString();
    const unknownText = [...unknown].map(([s, n]) => `${s} (${n})`).join(", ");
    if (unknownText) console.warn(`[sync] ${store.name}: status pesanan tidak dikenal, dibiarkan: ${unknownText}`);
    log(db, { storeId: store.id, kind: "orders", ok: true, message: `${created} pesanan baru, ${updated} diperbarui${unknownText ? `; status tidak dikenal dibiarkan: ${unknownText}` : ""}` });
  }
  return [...changed];
}

/** Retry the tracking number of arranged orders that still have none (Shopee issues it a few minutes after ship_order). */
async function fillTrackingNumbers(storeIds: string[]) {
  const db = readDB();
  const recent = Date.now() - 14 * 86400 * 1000;
  const found: { orderId: string; trackingNo: string }[] = [];
  for (const id of storeIds) {
    const store = db.stores.find((s) => s.id === id && syncable(s));
    const adapter = store && adapters[store.channel];
    if (!store || !adapter?.getTrackingNumber) continue;
    const pending = db.orders
      .filter((o) => o.storeId === id && !o.trackingNo && (o.status === "ready_to_ship" || o.status === "shipped") && Date.parse(o.createdAt) > recent)
      .slice(0, 20);
    if (!pending.length) continue;
    try {
      const s = await liveStore(id);
      for (const o of pending) {
        const t = await adapter.getTrackingNumber(s, o).catch(() => null);
        if (t) found.push({ orderId: o.id, trackingNo: t });
      }
    } catch {
      // Token problems are logged by liveStore; the next sync tries again.
    }
  }
  if (!found.length) return;
  await mutate(() =>
    writeDB((db) => {
      for (const f of found) {
        const o = db.orders.find((x) => x.id === f.orderId);
        if (o && !o.trackingNo) o.trackingNo = f.trackingNo;
      }
    }),
  );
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
  await loadSnapshot();
  const db = readDB();
  const targets = db.orders.filter((o) => ids.includes(o.id) && o.status === "to_process");
  const results: { id: string; trackingNo: string | null; error?: string }[] = [];
  for (const o of targets) {
    // Manual orders (storeId "manual") have no marketplace store: the ERP issues the tracking number.
    const store = db.stores.find((s) => s.id === o.storeId);
    try {
      if (MARKETPLACE_MODE === "live" && store && !syncable(store)) {
        if (!store.accessToken) throw new Error("Pesanan toko demo tidak bisa dikirim di mode live. Hapus data demo di halaman Toko.");
        if (!channelReady(store.channel)) throw new Error(`Kunci ${KEY_OWNER[store.channel]} belum diatur`);
        throw new Error("Token toko kedaluwarsa. Sambungkan ulang toko di halaman Toko Terhubung.");
      }
      const r = MARKETPLACE_MODE === "live" && store
        ? await adapters[store.channel].shipOrder(await liveStore(store.id), o)
        : { trackingNo: `${o.courier.split(" ")[0].toUpperCase().slice(0, 3)}${Date.now().toString().slice(-9)}${results.length}` };
      results.push({ id: o.id, trackingNo: r.trackingNo });
    } catch (e) {
      results.push({ id: o.id, trackingNo: null, error: (e as Error).message });
    }
  }
  if (!results.length) return results;
  await mutate(() =>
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
    }),
  );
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

export async function adjustStock(input: { sku: string; warehouseId: string; mode: "in" | "out" | "set"; qty: number; note: string; lotNo?: string; expiry?: string | null }) {
  writeDB((db) => {
    assertProduct(db, input.sku);
    assertWarehouse(db, input.warehouseId);
    assertQty(input.qty, 0);
    const r = row(db, input.sku, input.warehouseId);
    let delta = input.qty;
    if (input.mode === "out") delta = -input.qty;
    if (input.mode === "set") delta = input.qty - r.onHand;
    // Lot-tracked SKUs adjust one lot (lib/inventory/lots.ts); "set" then counts that lot only.
    const lot = isTracked(db, input.sku) ? planLotAdjust(db, input) : null;
    if (lot) delta = lot.delta;
    if (r.onHand + delta < r.reserved) throw new Error(`Stok fisik tidak boleh di bawah stok yang sudah dipesan (${r.reserved})`);
    lot?.apply();
    r.onHand += delta;
    move(db, {
      sku: input.sku,
      warehouseId: input.warehouseId,
      delta,
      reason: input.mode === "in" ? "adjust_in" : input.mode === "out" ? "adjust_out" : "opname",
      note: (input.note || (input.mode === "set" ? "Stock opname" : "Penyesuaian manual")) + (lot ? ` (lot ${lot.lotNo})` : ""),
      ...(lot ? { lotNo: lot.lotNo } : {}),
    });
  });
  await syncStock([input.sku]);
}

export async function transferStock(input: { sku: string; from: string; to: string; qty: number; lotNo?: string }) {
  writeDB((db) => {
    assertProduct(db, input.sku);
    assertWarehouse(db, input.from);
    assertWarehouse(db, input.to);
    assertQty(input.qty, 1);
    const a = row(db, input.sku, input.from);
    if (input.from === input.to) throw new Error("Gudang asal dan tujuan sama");
    if (a.onHand - a.reserved < input.qty) throw new Error("Stok tersedia di gudang asal tidak cukup");
    // Lot-tracked SKUs move lot by lot (named lot, else FEFO over sellable lots).
    const picks = transferLots(db, input);
    const lots = picks.length ? ` (lot ${picks.map((p) => `${p.lotNo}×${p.qty}`).join(", ")})` : "";
    a.onHand -= input.qty;
    row(db, input.sku, input.to).onHand += input.qty;
    move(db, { sku: input.sku, warehouseId: input.from, delta: -input.qty, reason: "transfer", note: `Transfer ke ${input.to}${lots}`, ...(lots ? { lotNo: picks.map((p) => p.lotNo).join(", ") } : {}) });
    move(db, { sku: input.sku, warehouseId: input.to, delta: input.qty, reason: "transfer", note: `Transfer dari ${input.from}${lots}`, ...(lots ? { lotNo: picks.map((p) => p.lotNo).join(", ") } : {}) });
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

/**
 * Copy a listing to another store (demo mode creates it locally). In live mode listings come from
 * importListings(); creating products on a marketplace is not supported.
 */
export async function copyListing(listingId: string, targetStoreId: string) {
  if (MARKETPLACE_MODE === "live") {
    // Creating products needs category/attribute mapping per marketplace; not implemented in the MVP.
    throw new Error("Salin listing ke marketplace asli belum didukung di MVP ini (butuh mapping kategori & atribut). Buat produknya di marketplace, lalu pakai \"Impor listing\".");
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

// ---------------------------------------------------------------------------
// Live stores: OAuth, tokens, listing import
// ---------------------------------------------------------------------------

const CHANNEL_FAMILY: Record<Channel, Channel[]> = { shopee: ["shopee"], tiktok: ["tiktok", "tokopedia"], tokopedia: ["tiktok", "tokopedia"] };

/**
 * Save the stores of one OAuth authorization (one per authorized shop) and return their ids.
 * A shop that is already connected (reconnect, or "Sambungkan ulang" after an expired token) gets
 * its tokens replaced in place; its listings, orders and settings stay.
 */
export async function addLiveStore(input: { channel: Channel } & AuthResult): Promise<string[]> {
  const accessToken = await encryptToken(input.accessToken);
  const refreshToken = await encryptToken(input.refreshToken);
  const tokenExpiresAt = new Date(Date.now() + input.expiresIn * 1000).toISOString();
  return writeDB((db) => {
    const ids: string[] = [];
    for (const shop of input.shops) {
      const channel = shop.channel ?? input.channel;
      const existing = db.stores.find((s) => CHANNEL_FAMILY[channel].includes(s.channel) && s.externalShopId === shop.externalShopId);
      if (existing) {
        existing.accessToken = accessToken;
        existing.refreshToken = refreshToken;
        existing.tokenExpiresAt = tokenExpiresAt;
        existing.status = "connected";
        delete existing.tokenError;
        if (input.authGroup) existing.authGroup = input.authGroup;
        else delete existing.authGroup;
        log(db, { storeId: existing.id, kind: "store", ok: true, message: "Toko disambungkan ulang, token diperbarui" });
        ids.push(existing.id);
        continue;
      }
      const id = newId("st");
      db.stores.push({
        id,
        channel,
        name: shop.name || `${channel} ${shop.externalShopId}`,
        externalShopId: shop.externalShopId,
        status: "connected",
        autoSync: true,
        lastSyncAt: null,
        accessToken,
        refreshToken,
        tokenExpiresAt,
        ...(input.authGroup ? { authGroup: input.authGroup } : {}),
      });
      log(db, { storeId: id, kind: "store", ok: true, message: "Toko terhubung via OAuth" });
      ids.push(id);
    }
    return ids;
  });
}

type Tokens = Pick<Store, "accessToken" | "refreshToken" | "tokenExpiresAt">;

/** Refreshes in flight, keyed by token owner, so concurrent callers in one isolate share one refresh. */
const refreshing = new Map<string, Promise<Tokens>>();

const groupOf = (db: DB, store: Store) => db.stores.filter((s) => s.id === store.id || (store.authGroup && s.authGroup === store.authGroup));

function needsRefresh(store: Store) {
  if (!store.tokenExpiresAt) return false;
  return Date.parse(store.tokenExpiresAt) - Date.now() < adapters[store.channel].refreshMarginMs;
}

async function refreshTokens(store: Store): Promise<Tokens> {
  let t;
  try {
    t = await adapters[store.channel].refreshToken(store);
  } catch (e) {
    // Rejected by the marketplace (revoked, refresh token expired): the seller has to reconnect.
    // A timeout or 5xx is not a verdict on the token: leave the store alone and try again next time.
    if (!(e instanceof MarketplaceError && e.transient)) {
      const message = (e as Error).message;
      await mutate(() =>
        writeDB((db) => {
          for (const s of groupOf(db, store)) {
            s.status = "expired";
            s.tokenError = message;
          }
          log(db, { storeId: store.id, kind: "store", ok: false, message: `Token gagal diperbarui, sambungkan ulang toko: ${message}` });
        }),
      );
    }
    throw e;
  }
  const tokens: Tokens = { accessToken: t.accessToken, refreshToken: t.refreshToken, tokenExpiresAt: new Date(Date.now() + t.expiresIn * 1000).toISOString() };
  const stored = { accessToken: await encryptToken(t.accessToken), refreshToken: await encryptToken(t.refreshToken) };
  // Save at once: Shopee's old refresh token stops working as soon as the new one is issued.
  await mutate(() =>
    writeDB((db) => {
      for (const s of groupOf(db, store)) {
        Object.assign(s, stored, { tokenExpiresAt: tokens.tokenExpiresAt, status: "connected" });
        delete s.tokenError;
      }
      log(db, { storeId: store.id, kind: "store", ok: true, message: "Token toko diperbarui otomatis" });
    }),
  );
  return tokens;
}

/**
 * The store with decrypted tokens, ready for an API call. Tokens that expire within the adapter's
 * margin (Shopee 30 minutes, TikTok 1 day) are refreshed first and saved at once; callers running
 * at the same time share one refresh, and later callers see the new expiry and skip it.
 * A store whose refresh was rejected is marked expired and throws until the seller reconnects.
 */
export async function liveStore(storeId: string): Promise<Store> {
  await loadSnapshot();
  const store = readDB().stores.find((s) => s.id === storeId);
  if (!store) throw new Error("Toko tidak ditemukan");
  if (store.status !== "connected") throw new MarketplaceError(store.channel, "Token toko kedaluwarsa. Sambungkan ulang toko di halaman Toko Terhubung.");
  const plain: Store = {
    ...store,
    accessToken: store.accessToken ? await decryptToken(store.accessToken) : undefined,
    refreshToken: store.refreshToken ? await decryptToken(store.refreshToken) : undefined,
  };
  if (!needsRefresh(store)) return plain;
  // Keyed by tenant too: two businesses may have connected the same marketplace account.
  const key = `${currentTenant()}:${store.authGroup ?? store.id}`;
  let pending = refreshing.get(key);
  if (!pending) {
    pending = refreshTokens(plain);
    refreshing.set(key, pending);
    const done = () => refreshing.delete(key);
    pending.then(done, done);
  }
  try {
    return { ...plain, ...(await pending) };
  } catch (e) {
    // A hiccup while the current token is still valid: carry on with it.
    if (e instanceof MarketplaceError && e.transient && store.tokenExpiresAt && Date.parse(store.tokenExpiresAt) > Date.now()) return plain;
    throw e;
  }
}

/**
 * Import every active variant of a live store as a listing (Shopee item+model, TikTok product+SKU).
 * New listings whose seller SKU equals a master SKU are mapped automatically; listings the marketplace
 * no longer returns are deactivated. Mapped listings then get the ERP's stock (syncStock).
 */
export async function importListings(storeId: string) {
  if (MARKETPLACE_MODE !== "live") throw new Error("Impor listing hanya untuk toko live (MARKETPLACE_MODE=live)");
  await loadSnapshot();
  const store = readDB().stores.find((s) => s.id === storeId);
  if (!store) throw new Error("Toko tidak ditemukan");
  if (!store.accessToken) throw new Error(`${store.name} adalah toko demo; impor listing hanya untuk toko yang dihubungkan lewat OAuth`);
  if (!channelReady(store.channel)) throw new Error(`Kunci ${KEY_OWNER[store.channel]} belum diatur`);
  let remote: RemoteListing[];
  try {
    remote = await adapters[store.channel].fetchListings(await liveStore(storeId));
  } catch (e) {
    const message = (e as Error).message;
    await mutate(() => writeDB((db) => log(db, { storeId, kind: "listing", ok: false, message: `Gagal impor listing: ${message}` })));
    throw new Error(`Gagal impor listing ${store.name}: ${message}`);
  }
  const result = await mutate(() => writeDB((db) => applyListings(db, storeId, remote)));
  if (result.mapped.length) await syncStock(result.mapped);
  return result;
}

const variantKey = (l: { externalItemId: string; externalModelId?: string }) => `${l.externalItemId}:${l.externalModelId ?? ""}`;

export function applyListings(db: DB, storeId: string, remote: RemoteListing[]) {
  if (!db.stores.some((s) => s.id === storeId)) throw new Error("Toko tidak ditemukan");
  const products = new Set(db.products.map((p) => p.sku));
  const perItem = new Map<string, number>();
  for (const r of remote) perItem.set(r.externalItemId, (perItem.get(r.externalItemId) ?? 0) + 1);
  const seen = new Set<string>();
  const mapped = new Set<string>();
  let created = 0, updated = 0, deactivated = 0;
  for (const r of remote) {
    seen.add(variantKey(r));
    const sellerSku = r.sellerSku?.trim().toUpperCase();
    const auto = sellerSku && products.has(sellerSku) ? sellerSku : null;
    let l = db.listings.find((x) => x.storeId === storeId && variantKey(x) === variantKey(r));
    // An item-level listing from before variants were imported becomes the variant when the item has only one.
    if (!l && r.externalModelId && perItem.get(r.externalItemId) === 1) {
      l = db.listings.find((x) => x.storeId === storeId && x.externalItemId === r.externalItemId && !x.externalModelId);
    }
    if (!l) {
      db.listings.push({
        id: newId("ls"),
        storeId,
        sku: auto,
        externalItemId: r.externalItemId,
        ...(r.externalModelId ? { externalModelId: r.externalModelId } : {}),
        ...(r.sellerSku ? { sellerSku: r.sellerSku } : {}),
        title: r.title,
        price: r.price,
        stock: r.stock,
        status: "active",
        lastSyncedAt: null,
      });
      created++;
      if (auto) mapped.add(auto);
      continue;
    }
    if (r.externalModelId) l.externalModelId = r.externalModelId;
    if (r.sellerSku) l.sellerSku = r.sellerSku;
    l.title = r.title;
    l.price = r.price;
    l.stock = r.stock;
    if (!l.sku && auto) {
      l.sku = auto;
      mapped.add(auto);
    }
    updated++;
  }
  // Variants the marketplace no longer returns (deleted, unlisted): stop pushing stock to them.
  // An empty answer deactivates nothing, in case the API returned nothing by mistake.
  if (remote.length) {
    for (const l of db.listings) {
      if (l.storeId === storeId && l.status === "active" && !seen.has(variantKey(l))) {
        l.status = "inactive";
        deactivated++;
      }
    }
  }
  log(db, {
    storeId,
    kind: "listing",
    ok: true,
    message: `Impor listing: ${created} baru, ${updated} diperbarui, ${mapped.size} SKU di-mapping otomatis${deactivated ? `, ${deactivated} dinonaktifkan` : ""}`,
  });
  return { created, updated, deactivated, mapped: [...mapped] };
}

/** TikTok Shop ⇄ Tokopedia: both come from one TikTok app, and the shop data does not always say which. */
export function setStoreChannel(storeId: string, channel: Channel) {
  writeDB((db) => {
    const s = db.stores.find((x) => x.id === storeId);
    if (!s) throw new Error("Toko tidak ditemukan");
    if (!CHANNEL_FAMILY.tiktok.includes(s.channel) || !CHANNEL_FAMILY.tiktok.includes(channel)) throw new Error("Channel hanya bisa diganti antara TikTok Shop dan Tokopedia");
    if (s.channel === channel) return;
    s.channel = channel;
    log(db, { storeId, kind: "store", ok: true, message: `Channel diganti ke ${channel === "tiktok" ? "TikTok Shop" : "Tokopedia"}` });
  });
}

type SeedIds = { skus: Set<string>; byKey: Partial<Record<keyof DB, Set<string>>> };
let seedIdsMemo: SeedIds | undefined;

/** Ids of the seed records (deterministic, whatever the seed date), to tell demo records from real ones. */
function seedIds(): SeedIds {
  if (seedIdsMemo) return seedIdsMemo;
  // The demo tenant's seed is the superset (it adds the PO waiting for approval).
  const seed = buildSeed(undefined, { tenantId: DEMO_TENANT });
  const byKey: SeedIds["byKey"] = {};
  for (const key of ["orders", "returns", "waves", "orderTags", "variantGroups", "suppliers", "purchaseOrders", "stocktakes", "payouts", "expenses", "movements"] as const) {
    byKey[key] = new Set(((seed[key] ?? []) as { id: string }[]).map((r) => r.id));
  }
  return (seedIdsMemo = { skus: new Set(seed.products.map((p) => p.sku)), byKey });
}

/** Whether the data still holds demo records (stores without OAuth token, or seed products/orders). */
export function hasDemoData(db: DB) {
  const { skus, byKey } = seedIds();
  return db.stores.some((s) => !s.accessToken) || db.products.some((p) => skus.has(p.sku)) || db.orders.some((o) => byKey.orders!.has(o.id));
}

/**
 * "Hapus data demo & mulai data asli": remove the demo stores (no OAuth token) with their listings and orders,
 * the seed products with their stock, bins and movements, the seed orders (manual/POS), and the seed fulfilment,
 * purchasing and finance records (matched by their fixed seed ids or by a removed order/store). Users, settings,
 * warehouses, stores connected through OAuth and records created by the user stay; references from those to
 * removed SKUs are cleared. Never runs on its own: owner action with a confirmation (app/actions.ts).
 */
export function wipeDemoData() {
  const { skus: seedSkus, byKey } = seedIds();
  const seedId = (key: keyof DB) => (r: { id: string }) => byKey[key]!.has(r.id);
  return writeDB((db) => {
    const demoStores = new Set(db.stores.filter((s) => !s.accessToken).map((s) => s.id));
    const before = { stores: db.stores.length, orders: db.orders.length, products: db.products.length, listings: db.listings.length };

    db.stores = db.stores.filter((s) => !demoStores.has(s.id));
    db.listings = db.listings.filter((l) => !demoStores.has(l.storeId));
    for (const l of db.listings) if (l.sku && seedSkus.has(l.sku)) l.sku = null;

    db.orders = db.orders.filter((o) => !demoStores.has(o.storeId) && !seedId("orders")(o));
    const orderIds = new Set(db.orders.map((o) => o.id));
    for (const o of db.orders) {
      for (const it of o.items) {
        if (it.sku && seedSkus.has(it.sku)) it.sku = null;
        if (it.components?.some((c) => seedSkus.has(c.sku))) delete it.components;
      }
    }

    // Products whose bundle points at a removed seed SKU keep the remaining components.
    db.products = db.products.filter((p) => !seedSkus.has(p.sku));
    for (const p of db.products) if (p.bundle) p.bundle = p.bundle.filter((c) => !seedSkus.has(c.sku));
    db.stock = db.stock.filter((r) => !seedSkus.has(r.sku));
    db.movements = db.movements.filter((m) => !seedSkus.has(m.sku) && !seedId("movements")(m));
    db.syncLogs = db.syncLogs.filter((l) => l.storeId && !demoStores.has(l.storeId));
    if (db.bins) db.bins = db.bins.filter((b) => !seedSkus.has(b.sku));

    if (db.returns) db.returns = db.returns.filter((r) => !seedId("returns")(r) && orderIds.has(r.orderId));
    if (db.waves) {
      db.waves = db.waves
        .filter((w) => !seedId("waves")(w))
        .map((w) => ({ ...w, orderIds: w.orderIds.filter((id) => orderIds.has(id)) }))
        .filter((w) => w.orderIds.length > 0);
    }
    if (db.orderTags) {
      db.orderTags = db.orderTags.filter((t) => !seedId("orderTags")(t));
      const tags = new Set(db.orderTags.map((t) => t.id));
      for (const o of db.orders) if (o.tags) o.tags = o.tags.filter((t) => tags.has(t));
    }
    if (db.variantGroups) db.variantGroups = db.variantGroups.filter((g) => !seedId("variantGroups")(g));
    if (db.suppliers) {
      db.suppliers = db.suppliers.filter((x) => !seedId("suppliers")(x));
      for (const x of db.suppliers) {
        x.skus = x.skus.filter((k) => !seedSkus.has(k));
        if (x.prices) x.prices = x.prices.filter((p) => !seedSkus.has(p.sku));
        if (x.lastPrices) x.lastPrices = x.lastPrices.filter((p) => !seedSkus.has(p.sku) && !byKey.purchaseOrders!.has(p.poId));
      }
    }
    if (db.purchaseOrders) db.purchaseOrders = db.purchaseOrders.filter((po) => !seedId("purchaseOrders")(po));
    if (db.stocktakes) db.stocktakes = db.stocktakes.filter((st) => !seedId("stocktakes")(st));
    wipeAdvancedDemo(db, seedSkus);
    if (db.payouts) db.payouts = db.payouts.filter((p) => !seedId("payouts")(p) && orderIds.has(p.orderId));
    if (db.expenses) db.expenses = db.expenses.filter((e) => !seedId("expenses")(e) && !(e.storeId && demoStores.has(e.storeId)));
    wipeTeamDemo(db);

    const removed = { stores: before.stores - db.stores.length, orders: before.orders - db.orders.length, products: before.products - db.products.length, listings: before.listings - db.listings.length };
    log(db, { storeId: null, kind: "store", ok: true, message: `Data demo dihapus: ${removed.stores} toko, ${removed.orders} pesanan, ${removed.products} produk, ${removed.listings} listing` });
    return removed;
  });
}

/** One sync round of the current tenant: pull orders, then push stock. */
export async function runSync() {
  await loadSnapshot();
  const orders = await pullOrders();
  const stock = await syncStock();
  return { orders, stockUpdates: stock.length, failed: stock.filter((s) => !s.ok).length };
}

// ---------------------------------------------------------------------------
// Cron: every tenant with live stores, a bounded number per run
// ---------------------------------------------------------------------------

/** Tenants synced per cron run (Workers cap subrequests per invocation). Override with SYNC_TENANTS_PER_RUN. */
export function syncTenantsPerRun() {
  const n = Number(process.env.SYNC_TENANTS_PER_RUN);
  return Number.isSafeInteger(n) && n > 0 ? n : 5;
}

export const SYNC_SLOT_MS = 5 * 60 * 1000;

/**
 * The tenants one cron run visits: in live mode those with stores connected through OAuth, in demo mode
 * every registered tenant. With more candidates than `perRun`, a round-robin window that moves one step
 * per 5-minute slot, so every tenant is visited once every ceil(n / perRun) runs without a stored cursor.
 */
export function tenantsForRun(tenants: Tenant[], perRun: number, slot: number, live = MARKETPLACE_MODE === "live"): string[] {
  const ids = tenants.filter((t) => !live || t.liveStores).map((t) => t.id).sort();
  if (ids.length <= perRun) return ids;
  const start = (slot * perRun) % ids.length;
  return Array.from({ length: perRun }, (_, i) => ids[(start + i) % ids.length]);
}

export type TenantSyncResult = { tenant: string; orders: number; stockUpdates: number; failed: number; error?: string };

/**
 * The cron route's work (Cloudflare Cron Trigger every 5 minutes): one sync round per selected tenant,
 * each in its own tenant context and its own snapshot scope, so one tenant's data never reaches another's
 * run and one failing tenant does not stop the others. A tenant whose live stores are all gone loses
 * its flag and drops out of later runs.
 */
export async function runSyncAllTenants(now = Date.now()) {
  await loadSnapshot(["tenants"]);
  const all = loadTenants();
  const ids = tenantsForRun(all, syncTenantsPerRun(), Math.floor(now / SYNC_SLOT_MS));
  const results: TenantSyncResult[] = [];
  for (const tenant of ids) {
    try {
      const r = await withScope(() =>
        withTenant(tenant, async () => {
          await loadSnapshot();
          const res = await runSync();
          if (MARKETPLACE_MODE === "live" && !readDB().stores.some((s) => s.accessToken)) await mutate(() => setTenantLiveStores(tenant, false));
          return res;
        }),
      );
      results.push({ tenant, ...r });
    } catch (e) {
      console.error(`[cron] sinkron tenant ${tenant} gagal:`, (e as Error).message);
      results.push({ tenant, orders: 0, stockUpdates: 0, failed: 0, error: (e as Error).message });
    }
  }
  const sum = (k: "orders" | "stockUpdates" | "failed") => results.reduce((a, r) => a + r[k], 0);
  return {
    tenants: results.length,
    candidates: all.filter((t) => MARKETPLACE_MODE !== "live" || t.liveStores).length,
    orders: sum("orders"),
    stockUpdates: sum("stockUpdates"),
    failed: sum("failed") + results.filter((r) => r.error).length,
    results,
  };
}
