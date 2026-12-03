import { withSales } from "./sales/seed";
import { withFinance } from "./finance/seed";
import { withFulfilment } from "./fulfilment/seed";
import { withInventory } from "./inventory/seed";
import { withTeam } from "./team/seed";
import type { DB, Listing, Order, OrderItem, Product, StockRow, Store } from "./types";

/** Deterministic PRNG so the demo data is the same every reset. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PRODUCTS: Omit<Product, "createdAt">[] = [
  { sku: "KMJ-OXF-PTH-M", name: "Kemeja Oxford Putih - M", category: "Fashion Pria", cost: 65000, price: 129000, weightGram: 250, emoji: "👔" },
  { sku: "KMJ-OXF-PTH-L", name: "Kemeja Oxford Putih - L", category: "Fashion Pria", cost: 65000, price: 129000, weightGram: 260, emoji: "👔" },
  { sku: "KAO-BSC-HTM-L", name: "Kaos Basic Cotton Hitam - L", category: "Fashion Pria", cost: 28000, price: 59000, weightGram: 180, emoji: "👕" },
  { sku: "KAO-BSC-NAV-L", name: "Kaos Basic Cotton Navy - L", category: "Fashion Pria", cost: 28000, price: 59000, weightGram: 180, emoji: "👕" },
  { sku: "HDY-ZIP-ABU-XL", name: "Hoodie Zipper Abu - XL", category: "Fashion Pria", cost: 95000, price: 189000, weightGram: 550, emoji: "🧥" },
  { sku: "GMS-RAYON-SAGE", name: "Gamis Rayon Sage", category: "Fashion Muslim", cost: 85000, price: 165000, weightGram: 400, emoji: "👗" },
  { sku: "HIJ-VOAL-MOCCA", name: "Hijab Voal Mocca", category: "Fashion Muslim", cost: 18000, price: 45000, weightGram: 90, emoji: "🧕" },
  { sku: "CLN-CHINO-KRM-32", name: "Celana Chino Krem - 32", category: "Fashion Pria", cost: 75000, price: 149000, weightGram: 450, emoji: "👖" },
  { sku: "SPT-SNK-PTH-42", name: "Sepatu Sneakers Putih - 42", category: "Sepatu", cost: 140000, price: 279000, weightGram: 900, emoji: "👟" },
  { sku: "TAS-TOTE-CNV", name: "Tas Tote Canvas", category: "Aksesoris", cost: 32000, price: 75000, weightGram: 220, emoji: "👜" },
  { sku: "TOP-BUCKET-HTM", name: "Topi Bucket Hitam", category: "Aksesoris", cost: 20000, price: 49000, weightGram: 120, emoji: "🧢" },
  { sku: "KOS-ANKLE-3P", name: "Kaos Kaki Ankle (3 Pasang)", category: "Aksesoris", cost: 12000, price: 35000, weightGram: 100, emoji: "🧦" },
  { sku: "DMP-KULIT-CKL", name: "Dompet Kulit Cokelat", category: "Aksesoris", cost: 55000, price: 119000, weightGram: 150, emoji: "👛" },
  { sku: "JAM-ANLG-SLV", name: "Jam Tangan Analog Silver", category: "Aksesoris", cost: 110000, price: 239000, weightGram: 200, emoji: "⌚" },
];

const STORES: Store[] = [
  { id: "st_shopee_1", channel: "shopee", name: "Rumah Fashion (Shopee)", externalShopId: "812345601", status: "connected", autoSync: true, lastSyncAt: null },
  { id: "st_tiktok_1", channel: "tiktok", name: "Rumah Fashion (TikTok Shop)", externalShopId: "ROW_7Gx2kQ", status: "connected", autoSync: true, lastSyncAt: null },
  { id: "st_tokped_1", channel: "tokopedia", name: "Rumah Fashion Official (Tokopedia)", externalShopId: "ROW_9TpLm3", status: "connected", autoSync: true, lastSyncAt: null },
];

const FIRST = ["Andi", "Budi", "Citra", "Dewi", "Eka", "Fajar", "Gita", "Hendra", "Indah", "Joko", "Kiki", "Lina", "Made", "Nur", "Putri", "Rizky", "Sari", "Tono", "Wulan", "Yusuf"];
const LAST = ["Saputra", "Wijaya", "Lestari", "Pratama", "Hidayat", "Nugroho", "Rahma", "Siregar", "Kusuma", "Santoso"];
const CITIES = ["Jakarta Selatan", "Bandung", "Surabaya", "Medan", "Semarang", "Yogyakarta", "Makassar", "Depok", "Bekasi", "Denpasar", "Malang", "Palembang"];
const COURIERS: Record<Store["channel"], string[]> = {
  shopee: ["SPX Express", "J&T Express", "JNE Reguler"],
  tiktok: ["J&T Express", "JNE Reguler", "SiCepat"],
  tokopedia: ["GoSend", "J&T Express", "AnterAja"],
};

export const PLATFORM_FEE_RATE: Record<Store["channel"], number> = {
  shopee: 0.08,
  tiktok: 0.075,
  tokopedia: 0.075,
};

export function randomBuyer(rnd: () => number) {
  return {
    buyerName: `${FIRST[Math.floor(rnd() * FIRST.length)]} ${LAST[Math.floor(rnd() * LAST.length)]}`,
    buyerCity: CITIES[Math.floor(rnd() * CITIES.length)],
  };
}

export function randomCourier(rnd: () => number, channel: Store["channel"]) {
  const list = COURIERS[channel];
  return list[Math.floor(rnd() * list.length)];
}

export function makeRng(seed = Date.now()) {
  return mulberry32(seed);
}

/** `tenantId`: the tenant the seed is for (demo-only extras such as purchase approvals; PIN hashes are bound to it). */
export function buildSeed(now = new Date(), opts: { tenantId?: string } = {}): DB {
  const rnd = mulberry32(20261113);
  const day = 24 * 3600 * 1000;
  const iso = (ms: number) => new Date(ms).toISOString();

  const products: Product[] = PRODUCTS.map((p) => ({ ...p, createdAt: iso(now.getTime() - 60 * day) }));

  const warehouses = [
    { id: "wh_jkt", name: "Gudang Utama", city: "Jakarta" },
    { id: "wh_sby", name: "Gudang Cabang", city: "Surabaya" },
  ];

  // Listings: every product on Shopee & TikTok, most on Tokopedia.
  const listings: Listing[] = [];
  let itemSeq = 1;
  for (const store of STORES) {
    for (const p of products) {
      if (store.channel === "tokopedia" && rnd() < 0.25) continue;
      const markup = store.channel === "shopee" ? 0 : store.channel === "tiktok" ? -2000 : 1000;
      listings.push({
        id: `ls_${itemSeq}`,
        storeId: store.id,
        sku: p.sku,
        externalItemId: String(store.channel === "shopee" ? 2200000000 + itemSeq : 1729000000000 + itemSeq),
        title: p.name,
        price: p.price + markup,
        stock: 0,
        status: "active",
        lastSyncedAt: null,
      });
      itemSeq++;
    }
  }
  // A couple of unmapped listings (common in real life: listing exists on marketplace but not linked to a master SKU).
  listings.push(
    { id: `ls_${itemSeq++}`, storeId: "st_shopee_1", sku: null, externalItemId: "2200009991", title: "[BUNDLING] Kaos Basic Isi 2 Hitam+Navy", price: 109000, stock: 15, status: "active", lastSyncedAt: null },
    { id: `ls_${itemSeq++}`, storeId: "st_tiktok_1", sku: null, externalItemId: "1729000009992", title: "Kemeja Oxford Putih Premium Slimfit", price: 135000, stock: 8, status: "active", lastSyncedAt: null },
  );

  // Initial stock.
  const stock: StockRow[] = [];
  for (const p of products) {
    stock.push({ sku: p.sku, warehouseId: "wh_jkt", onHand: 20 + Math.floor(rnd() * 90), reserved: 0 });
    stock.push({ sku: p.sku, warehouseId: "wh_sby", onHand: Math.floor(rnd() * 30), reserved: 0 });
  }
  // Make a couple of items low on stock for the alerts.
  stock.find((s) => s.sku === "JAM-ANLG-SLV" && s.warehouseId === "wh_jkt")!.onHand = 4;
  stock.find((s) => s.sku === "JAM-ANLG-SLV" && s.warehouseId === "wh_sby")!.onHand = 0;
  stock.find((s) => s.sku === "SPT-SNK-PTH-42" && s.warehouseId === "wh_jkt")!.onHand = 7;
  stock.find((s) => s.sku === "SPT-SNK-PTH-42" && s.warehouseId === "wh_sby")!.onHand = 1;

  const movements = stock.map((s, i) => ({
    id: `mv_${i + 1}`,
    at: iso(now.getTime() - 30 * day),
    sku: s.sku,
    warehouseId: s.warehouseId,
    delta: s.onHand,
    reason: "initial" as const,
    note: "Stok awal",
  }));

  // Orders over the last 30 days.
  const orders: Order[] = [];
  let orderSeq = 1;
  const listingsByStore = new Map<string, Listing[]>();
  for (const l of listings) {
    if (!l.sku) continue;
    listingsByStore.set(l.storeId, [...(listingsByStore.get(l.storeId) ?? []), l]);
  }
  for (let d = 29; d >= 0; d--) {
    const perDay = 6 + Math.floor(rnd() * 10) + (d < 7 ? 3 : 0);
    for (let k = 0; k < perDay; k++) {
      const store = STORES[rnd() < 0.45 ? 0 : rnd() < 0.6 ? 1 : 2];
      const pool = listingsByStore.get(store.id)!;
      const nItems = rnd() < 0.75 ? 1 : 2;
      const items: OrderItem[] = [];
      for (let n = 0; n < nItems; n++) {
        const l = pool[Math.floor(rnd() * pool.length)];
        if (items.some((i) => i.listingId === l.id)) continue;
        items.push({ listingId: l.id, sku: l.sku, name: l.title, qty: rnd() < 0.8 ? 1 : 2, price: l.price });
      }
      const subtotal = items.reduce((s, i) => s + i.qty * i.price, 0);
      const shippingFee = 9000 + Math.floor(rnd() * 4) * 3000;
      const createdAt = now.getTime() - d * day - Math.floor(rnd() * 20 * 3600 * 1000);
      let status: Order["status"];
      if (d >= 4) status = rnd() < 0.94 ? "completed" : "cancelled";
      else if (d >= 2) status = rnd() < 0.85 ? "shipped" : "completed";
      else if (d === 1) status = rnd() < 0.5 ? "ready_to_ship" : "shipped";
      else status = rnd() < 0.15 ? "unpaid" : rnd() < 0.7 ? "to_process" : "ready_to_ship";
      const prefix = store.channel === "shopee" ? "2611" : store.channel === "tiktok" ? "5779" : "INV/2611/";
      orders.push({
        id: `od_${orderSeq}`,
        storeId: store.id,
        externalOrderId: `${prefix}${String(100000 + orderSeq * 37).padStart(8, "0")}`,
        createdAt: iso(createdAt),
        ...randomBuyer(rnd),
        items,
        subtotal,
        shippingFee,
        platformFee: Math.round(subtotal * PLATFORM_FEE_RATE[store.channel]),
        total: subtotal + shippingFee,
        status,
        courier: randomCourier(rnd, store.channel),
        trackingNo: ["shipped", "completed"].includes(status) || status === "ready_to_ship" ? `TRK${(9000000 + orderSeq * 13).toString()}` : null,
        warehouseId: rnd() < 0.8 ? "wh_jkt" : "wh_sby",
        stockReserved: false,
        // Historic shipped orders are already reflected in the initial stock.
        stockDeducted: status === "shipped" || status === "completed",
      });
      orderSeq++;
    }
  }

  // Reserve stock for orders that are paid but not yet shipped.
  for (const o of orders) {
    if (o.status === "to_process" || o.status === "ready_to_ship") {
      for (const it of o.items) {
        const row = stock.find((s) => s.sku === it.sku && s.warehouseId === o.warehouseId);
        if (row) row.reserved += it.qty;
      }
      o.stockReserved = true;
    }
  }
  // Ensure reserved never exceeds on hand in the seed.
  for (const s of stock) if (s.reserved > s.onHand) s.onHand = s.reserved;

  // Start with marketplaces in sync: listing stock = available stock (100% push).
  const syncedAt = iso(now.getTime() - 15 * 60 * 1000);
  for (const l of listings) {
    if (!l.sku) continue;
    l.stock = stock.filter((s) => s.sku === l.sku).reduce((a, s) => a + s.onHand - s.reserved, 0);
    l.lastSyncedAt = syncedAt;
  }

  return withSales(now, withTeam(now, withFinance(now, withInventory(now, withFulfilment(now, {
    version: 1,
    stores: STORES.map((s) => ({ ...s, lastSyncAt: iso(now.getTime() - 15 * 60 * 1000) })),
    products,
    warehouses,
    stock,
    listings,
    orders,
    movements,
    syncLogs: [],
    settings: { stockPushPercent: 100, lowStockThreshold: 10, defaultWarehouseId: "wh_jkt" },
  }))), { tenantId: opts.tenantId ?? "t1" }), { tenantId: opts.tenantId ?? "t1" });
}

/**
 * Data for a newly registered business: no demo records, only default settings and one warehouse
 * (orders and stock need a default warehouse to point at; the Owner can rename it).
 */
export function buildEmptyDB(businessName?: string): DB {
  return {
    version: 1,
    stores: [],
    products: [],
    warehouses: [{ id: "wh_utama", name: "Gudang Utama", city: "" }],
    stock: [],
    listings: [],
    orders: [],
    movements: [],
    syncLogs: [],
    settings: { stockPushPercent: 100, lowStockThreshold: 10, defaultWarehouseId: "wh_utama", ...(businessName ? { businessName } : {}) },
  };
}
