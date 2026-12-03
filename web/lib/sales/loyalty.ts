// Loyalty points, vouchers and automatic promos (pure). Only manual orders and POS sales use them:
// marketplace promos come from the marketplace.
import { countsAsSale } from "../analytics";
import type { DB } from "../types";
import { loyaltyOf, salesList } from "./store";
import type { LoyaltySettings, Promo, PromoInput, Voucher } from "./types";

/** Points earned on a net amount (after discounts, before PPN and shipping). */
export const pointsFor = (amount: number, s: LoyaltySettings) => (s.enabled && s.rpPerPoint > 0 ? Math.floor(Math.max(0, amount) / s.rpPerPoint) : 0);

/**
 * Points balance, derived from orders so cancellations need no bookkeeping: points earned count once the
 * order counts as a sale (paid, not cancelled); points redeemed count unless the order was cancelled
 * (cancelling gives them back). Plus manual adjustments.
 */
export function pointsBalance(db: DB, customerId: string, excludeOrderId?: string) {
  let n = 0;
  for (const o of db.orders) {
    if (o.sales?.customerId !== customerId || o.id === excludeOrderId) continue;
    if (countsAsSale(o)) n += o.sales.pointsEarned ?? 0;
    if (o.status !== "cancelled") n -= o.sales.pointsRedeemed ?? 0;
  }
  const c = salesList(db, "customers").find((x) => x.id === customerId);
  for (const a of c?.pointAdjustments ?? []) n += a.delta;
  return n;
}

export const inDateRange = (today: string, start: string, end: string) => (!start || today >= start) && (!end || today <= end);

/** Uses of a voucher code on orders that were not cancelled (optionally only one customer's). */
export function voucherUses(db: DB, code: string, customerId?: string, excludeOrderId?: string) {
  const c = code.toUpperCase();
  return db.orders.filter((o) => o.sales?.voucherCode === c && o.status !== "cancelled" && o.id !== excludeOrderId && (!customerId || o.sales.customerId === customerId)).length;
}

export type CartLineForDiscount = { sku: string; qty: number; price: number; category: string };

/**
 * Discount of a voucher on a cart. Throws a user-facing reason when the code cannot be used:
 * unknown, inactive, outside its dates, below minimum spend, usage limit reached, per-customer limit
 * reached (needs a customer), or no matching item.
 */
export function voucherDiscount(db: DB, code: string, lines: CartLineForDiscount[], ctx: { customerId?: string; today: string; excludeOrderId?: string }): { voucher: Voucher; amount: number } {
  const c = code.trim().toUpperCase();
  const v = salesList(db, "vouchers").find((x) => x.code === c);
  if (!v) throw new Error(`Kode voucher "${c}" tidak ditemukan`);
  if (!v.active) throw new Error(`Voucher ${c} sedang nonaktif`);
  if (v.startDate && ctx.today < v.startDate) throw new Error(`Voucher ${c} baru berlaku mulai ${v.startDate}`);
  if (v.endDate && ctx.today > v.endDate) throw new Error(`Voucher ${c} sudah berakhir ${v.endDate}`);
  const gross = lines.reduce((a, l) => a + l.price * l.qty, 0);
  if (gross < v.minSpend) throw new Error(`Voucher ${c} butuh belanja minimal Rp${v.minSpend.toLocaleString("id-ID")}`);
  if (v.maxUses > 0 && voucherUses(db, c, undefined, ctx.excludeOrderId) >= v.maxUses) throw new Error(`Kuota voucher ${c} sudah habis`);
  if (v.maxUsesPerCustomer > 0) {
    if (!ctx.customerId) throw new Error(`Voucher ${c} hanya untuk pelanggan terdaftar: isi nomor HP pelanggan`);
    if (voucherUses(db, c, ctx.customerId, ctx.excludeOrderId) >= v.maxUsesPerCustomer) throw new Error(`Pelanggan ini sudah memakai voucher ${c} ${v.maxUsesPerCustomer}×`);
  }
  const scoped = v.skus.length || v.categories.length;
  const eligible = scoped ? lines.filter((l) => v.skus.includes(l.sku) || v.categories.includes(l.category)) : lines;
  const base = eligible.reduce((a, l) => a + l.price * l.qty, 0);
  if (!base) throw new Error(`Voucher ${c} tidak berlaku untuk produk di keranjang`);
  let amount = v.kind === "percent" ? Math.round((base * v.value) / 100) : v.value;
  if (v.kind === "percent" && v.maxDiscount > 0) amount = Math.min(amount, v.maxDiscount);
  return { voucher: v, amount: Math.min(amount, base) };
}

/** Discount one promo gives on a cart (0 when it does not apply). Buy X get Y: the Y units become free. */
export function promoDiscount(p: Promo, lines: CartLineForDiscount[], today: string) {
  if (!p.active || !inDateRange(today, p.startDate, p.endDate)) return 0;
  const gross = lines.reduce((a, l) => a + l.price * l.qty, 0);
  if (p.kind === "threshold") {
    if (gross < p.minSpend || gross <= 0) return 0;
    return Math.min(gross, p.percent > 0 ? Math.round((gross * p.percent) / 100) : p.amount);
  }
  const qtyOf = (sku: string) => lines.filter((l) => l.sku === sku).reduce((a, l) => a + l.qty, 0);
  // Free units are priced at the cheapest line of the SKU (lines of one SKU can carry different prices).
  const priceOf = (sku: string) => Math.min(...lines.filter((l) => l.sku === sku).map((l) => l.price));
  if (p.buyQty < 1 || p.getQty < 1) return 0;
  let free: number;
  if (p.buySku === p.getSku) free = Math.floor(qtyOf(p.buySku) / (p.buyQty + p.getQty)) * p.getQty;
  else free = Math.min(Math.floor(qtyOf(p.buySku) / p.buyQty) * p.getQty, qtyOf(p.getSku));
  return free > 0 ? free * priceOf(p.getSku) : 0;
}

/** The automatic promo with the largest discount (one promo per sale). */
export function bestPromo(db: DB, lines: CartLineForDiscount[], today: string): { promo: Promo; amount: number } | null {
  let best: { promo: Promo; amount: number } | null = null;
  for (const p of salesList(db, "promos")) {
    const amount = promoDiscount(p, lines, today);
    if (amount > 0 && (!best || amount > best.amount)) best = { promo: p, amount };
  }
  return best;
}

export function promoLabel(p: Promo) {
  return p.kind === "bxgy" ? `${p.name} (beli ${p.buyQty} gratis ${p.getQty})` : p.name;
}

export const loyaltySettings = loyaltyOf;

export type VoucherInput = Omit<Voucher, "id" | "createdAt">;

export function validateVoucher(db: DB, v: VoucherInput, selfId?: string): VoucherInput {
  const code = v.code.trim().toUpperCase();
  if (!/^[A-Z0-9-]{3,20}$/.test(code)) throw new Error("Kode voucher 3–20 huruf besar, angka, atau tanda minus");
  if (salesList(db, "vouchers").some((x) => x.code === code && x.id !== selfId)) throw new Error(`Kode ${code} sudah dipakai`);
  if (v.kind !== "percent" && v.kind !== "amount") throw new Error("Jenis voucher tidak valid");
  if (v.kind === "percent" && (!(v.value > 0) || v.value > 100)) throw new Error("Persen diskon 1–100");
  if (v.kind === "amount" && (!Number.isSafeInteger(v.value) || v.value <= 0)) throw new Error("Nilai potongan tidak valid");
  for (const [k, label] of [["maxDiscount", "Maksimal potongan"], ["minSpend", "Minimal belanja"], ["maxUses", "Kuota"], ["maxUsesPerCustomer", "Batas per pelanggan"]] as const) {
    if (!Number.isSafeInteger(v[k]) || v[k] < 0) throw new Error(`${label} tidak valid`);
  }
  const date = /^\d{4}-\d{2}-\d{2}$/;
  if ((v.startDate && !date.test(v.startDate)) || (v.endDate && !date.test(v.endDate))) throw new Error("Tanggal tidak valid");
  if (v.startDate && v.endDate && v.endDate < v.startDate) throw new Error("Tanggal akhir sebelum tanggal mulai");
  for (const s of v.skus) if (!db.products.some((p) => p.sku === s)) throw new Error(`SKU "${s}" tidak ditemukan`);
  return { ...v, code };
}

export function validatePromo(db: DB, p: PromoInput): PromoInput {
  const name = p.name.trim();
  if (!name || name.length > 60) throw new Error("Nama promo 1–60 karakter");
  if (p.startDate && p.endDate && p.endDate < p.startDate) throw new Error("Tanggal akhir sebelum tanggal mulai");
  if (p.kind === "bxgy") {
    for (const s of [p.buySku, p.getSku]) if (!db.products.some((x) => x.sku === s)) throw new Error(`SKU "${s}" tidak ditemukan`);
    if (!Number.isSafeInteger(p.buyQty) || p.buyQty < 1 || !Number.isSafeInteger(p.getQty) || p.getQty < 1) throw new Error("Jumlah beli dan gratis minimal 1");
  } else if (p.kind === "threshold") {
    if (!Number.isSafeInteger(p.minSpend) || p.minSpend < 1) throw new Error("Minimal belanja tidak valid");
    if (!(p.percent > 0 && p.percent <= 100) && !(Number.isSafeInteger(p.amount) && p.amount > 0)) throw new Error("Isi persen diskon atau potongan rupiah");
  } else throw new Error("Jenis promo tidak valid");
  return { ...p, name };
}
