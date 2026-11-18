import { CHANNEL_LABEL, dayKey } from "../format";
import type { Channel, DB, ManualSalesChannel, Order, OrderTag, PaymentStatus, PickWave, ReturnCondition, ReturnRequest, ReturnStatus, StockMovement, TagColor } from "../types";

/** storeId used by orders created in the ERP (no marketplace store behind them). */
export const MANUAL_STORE_ID = "manual";

/** Channel shown for an order: a marketplace, or "manual" for ERP-created orders. */
export type OrderChannel = Channel | "manual";

export const ORDER_CHANNEL_LABEL: Record<OrderChannel, string> = { ...CHANNEL_LABEL, manual: "Manual" };

export const SALES_CHANNEL_LABEL: Record<ManualSalesChannel, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  offline: "Toko offline",
  website: "Website",
  lainnya: "Lainnya",
};

export const PAYMENT_LABEL: Record<PaymentStatus, string> = { paid: "Lunas", unpaid: "Belum bayar", cod: "COD (bayar di tempat)" };

export const TAG_COLORS: TagColor[] = ["primary", "success", "warning", "danger", "info", "neutral"];
export const TAG_COLOR_LABEL: Record<TagColor, string> = { primary: "Biru", success: "Hijau", warning: "Kuning", danger: "Merah", info: "Biru muda", neutral: "Abu-abu" };

export const RETURN_STATUS_LABEL: Record<ReturnStatus, string> = {
  requested: "Diajukan",
  received: "Diterima di gudang",
  completed: "Selesai",
  rejected: "Ditolak",
};

export const RETURN_CONDITION_LABEL: Record<ReturnCondition, string> = { sellable: "Layak jual", damaged: "Rusak" };

export const RETURN_REASONS = ["Barang rusak saat diterima", "Salah kirim barang", "Ukuran tidak sesuai", "Tidak sesuai deskripsi", "Barang kurang", "Pembeli berubah pikiran", "Lainnya"];

export const isManual = (o: Order) => o.source === "manual" || o.storeId === MANUAL_STORE_ID;

export function orderChannel(db: DB, o: Order): OrderChannel | null {
  if (isManual(o)) return "manual";
  return db.stores.find((s) => s.id === o.storeId)?.channel ?? null;
}

/** Store name for display; manual orders show their sales channel. */
export function orderStoreName(db: DB, o: Order) {
  if (o.pos) return "Kasir (POS)";
  if (isManual(o)) return `Manual · ${SALES_CHANNEL_LABEL[o.salesChannel ?? "lainnya"]}`;
  return db.stores.find((s) => s.id === o.storeId)?.name ?? "(toko dihapus)";
}

/** Seller name for documents (invoice header). */
export function sellerName(db: DB, o: Order) {
  if (!isManual(o)) {
    const s = db.stores.find((x) => x.id === o.storeId);
    if (s) return s.name;
  }
  // No business profile yet: fall back to the first store name without its channel suffix.
  return db.settings.businessName || db.stores[0]?.name.replace(/\s*\([^)]*\)\s*$/, "") || "Toko Anda";
}

// Older db.json files have none of these collections: default them on every read.
export const returnsOf = (db: DB): ReturnRequest[] => (db.returns ??= []);
export const wavesOf = (db: DB): PickWave[] => (db.waves ??= []);
export const tagsOf = (db: DB): OrderTag[] => (db.orderTags ??= []);

/** Read-only variants for pages (never mutate a snapshot). */
export const listReturns = (db: DB): ReturnRequest[] => db.returns ?? [];
export const listWaves = (db: DB): PickWave[] => db.waves ?? [];
export const listTags = (db: DB): OrderTag[] => db.orderTags ?? [];

export function stockRow(db: DB, sku: string, warehouseId: string) {
  let r = db.stock.find((s) => s.sku === sku && s.warehouseId === warehouseId);
  if (!r) {
    r = { sku, warehouseId, onHand: 0, reserved: 0 };
    db.stock.push(r);
  }
  return r;
}

export function pushMovement(db: DB, m: Omit<StockMovement, "id" | "at">, newId: (p: string) => string) {
  db.movements.push({ id: newId("mv"), at: new Date().toISOString(), ...m });
}

/** Next sequential number for today, e.g. RT-261118-003. */
export function nextNumber(prefix: string, existing: string[], now = new Date()) {
  const day = dayKey(now).slice(2).replace(/-/g, "");
  const head = `${prefix}-${day}-`;
  const max = existing.filter((n) => n.startsWith(head)).reduce((m, n) => Math.max(m, Number(n.slice(head.length)) || 0), 0);
  return `${head}${String(max + 1).padStart(3, "0")}`;
}
