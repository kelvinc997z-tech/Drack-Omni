// In-store POS sale: validation and totals. Pure (no db import) so tests and the client share it.
import { mergeLines, physicalLines } from "../inventory/bundles";
import { expiredQty } from "../inventory/lots";
import type { DB, PaymentMethod } from "../types";

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = { cash: "Tunai", qris: "QRIS", transfer: "Transfer bank", card: "Kartu debit/kredit" };
export const PAYMENT_METHODS = Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[];

export type CartLine = { sku: string; qty: number };
export type PosInput = {
  warehouseId: string;
  lines: CartLine[];
  /** Cart discount in rupiah. */
  discount: number;
  payment: string;
  cashReceived: number;
  customer: string;
  /** Customer, voucher, points and price overrides (lib/sales/checkout.ts). Optional. */
  sales?: PosSalesInput;
};

export type PosSalesInput = { customerId?: string; phone?: string; voucherCode?: string; redeemPoints?: number; prices?: Record<string, number>; allowOverride?: boolean };

export function cartTotals(lines: { price: number; qty: number }[], discount: number, cashReceived: number) {
  const gross = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const disc = Math.min(Math.max(0, Math.round(discount)), gross);
  const total = gross - disc;
  return { gross, discount: disc, total, change: Math.max(0, cashReceived - total) };
}

/** Free stock (on hand minus reserved, minus units in expired lots) of a physical SKU in one warehouse. */
export function freeStock(db: DB, sku: string, warehouseId: string) {
  const r = db.stock.find((s) => s.sku === sku && s.warehouseId === warehouseId);
  return r ? r.onHand - r.reserved - expiredQty(db, sku, warehouseId) : 0;
}

/**
 * Validate a cart against the current DB. Throws a user-facing message on the first problem.
 * Stock is checked per warehouse on physical SKUs (bundles expand to their components), so a
 * sale can never take stock that marketplace orders already reserved.
 */
export function validateSale(db: DB, input: PosInput, opts: { skipCashCheck?: boolean } = {}) {
  if (!db.warehouses.some((w) => w.id === input.warehouseId)) throw new Error("Pilih outlet/gudang yang valid");
  const merged = new Map<string, number>();
  for (const l of input.lines) {
    if (!Number.isInteger(l.qty) || l.qty < 1 || l.qty > 9999) throw new Error(`Jumlah ${l.sku} tidak valid`);
    merged.set(l.sku, (merged.get(l.sku) ?? 0) + l.qty);
  }
  if (!merged.size) throw new Error("Keranjang masih kosong");
  const items = [...merged].map(([sku, qty]) => {
    const p = db.products.find((x) => x.sku === sku);
    if (!p) throw new Error(`SKU "${sku}" tidak ditemukan`);
    return { listingId: "", sku, name: p.name, qty, price: p.price };
  });
  for (const [sku, need] of mergeLines(physicalLines(db, items))) {
    const free = freeStock(db, sku, input.warehouseId);
    if (free < need) throw new Error(`Stok ${sku} di outlet ini tidak cukup (tersedia ${Math.max(0, free)}, perlu ${need})`);
  }
  if (!(PAYMENT_METHODS as string[]).includes(input.payment)) throw new Error("Metode pembayaran tidak valid");
  if (!Number.isInteger(input.discount) || input.discount < 0) throw new Error("Diskon tidak valid");
  const totals = cartTotals(items, input.discount, input.cashReceived);
  if (input.discount > totals.gross) throw new Error("Diskon melebihi total belanja");
  if (!opts.skipCashCheck && input.payment === "cash" && (!Number.isInteger(input.cashReceived) || input.cashReceived < totals.total)) throw new Error("Uang diterima kurang dari total");
  return { items, totals, payment: input.payment as PaymentMethod };
}
