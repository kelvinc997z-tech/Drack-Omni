// Sales pricing engine for manual orders and POS sales (pure, no db import): pricelist prices, one automatic
// promo, one voucher, a manual cart discount, loyalty points, then PPN. Marketplace orders never pass here.
//
// Stacking rules, in this order:
//  1. Each line gets the customer's pricelist price (Owner/Admin may override it).
//  2. At most one automatic promo: the one with the largest discount.
//  3. At most one voucher. A voucher that is not "stackable" replaces the automatic promo.
//  4. The manual cart discount (POS), capped at what is left.
//  5. Points last, capped by the loyalty setting's max percent of what is left.
//  6. PPN on the remainder when the business is PKP.
import { dayKey } from "../format";
import type { DB, Order } from "../types";
import { matchOrCreateCustomer } from "./customers";
import { bestPromo, pointsBalance, pointsFor, promoLabel, voucherDiscount, type CartLineForDiscount } from "./loyalty";
import { pricelistOfCustomer, resolvePrice } from "./pricelists";
import { loyaltyOf, salesList } from "./store";
import { goodsTotal, taxFor } from "./tax";
import type { OrderDiscount, OrderSales, TaxBreakdown } from "./types";

export type CheckoutInput = {
  customerId?: string;
  lines: { sku: string; qty: number; price?: number }[];
  voucherCode?: string;
  redeemPoints?: number;
  /** POS cart discount in rupiah. */
  manualDiscount?: number;
  /** Owner/Admin: a given line price replaces the pricelist price. Others: given prices are ignored. */
  allowOverride?: boolean;
  today?: string;
  excludeOrderId?: string;
};

export type PricedCart = {
  lines: { sku: string; name: string; qty: number; price: number; base: number; source: "base" | "pricelist" | "override" }[];
  itemsGross: number;
  discounts: OrderDiscount[];
  discountTotal: number;
  /** Amount after every discount: what PPN is computed on. */
  net: number;
  tax?: TaxBreakdown;
  /** Net revenue: DPP when PKP, else net. Becomes Order.subtotal. */
  subtotal: number;
  /** What the buyer pays for the goods (before shipping). */
  goods: number;
  pointsEarned: number;
  pointsRedeemed: number;
  voucherCode?: string;
  priceOverride: boolean;
  notes: string[];
};

export function priceCart(db: DB, input: CheckoutInput): PricedCart {
  const today = input.today ?? dayKey(new Date());
  const pl = pricelistOfCustomer(db, input.customerId);
  const notes: string[] = [];
  let priceOverride = false;
  const lines = input.lines.map((l) => {
    if (!Number.isSafeInteger(l.qty) || l.qty < 1) throw new Error(`Jumlah ${l.sku} tidak valid`);
    const r = resolvePrice(db, l.sku, l.qty, pl);
    const name = db.products.find((p) => p.sku === l.sku)!.name;
    if (l.price !== undefined && l.price !== r.price && input.allowOverride) {
      if (!Number.isSafeInteger(l.price) || l.price < 0) throw new Error(`Harga ${l.sku} tidak valid`);
      priceOverride = true;
      return { sku: l.sku, name, qty: l.qty, price: l.price, base: r.base, source: "override" as const };
    }
    return { sku: l.sku, name, qty: l.qty, price: r.price, base: r.base, source: r.source };
  });
  const itemsGross = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const forDiscount: CartLineForDiscount[] = lines.map((l) => ({ sku: l.sku, qty: l.qty, price: l.price, category: db.products.find((p) => p.sku === l.sku)?.category ?? "" }));

  const discounts: OrderDiscount[] = [];
  const promo = bestPromo(db, forDiscount, today);
  let voucherCode: string | undefined;
  if (input.voucherCode?.trim()) {
    const v = voucherDiscount(db, input.voucherCode, forDiscount, { customerId: input.customerId, today, excludeOrderId: input.excludeOrderId });
    voucherCode = v.voucher.code;
    if (promo && v.voucher.stackable) discounts.push({ kind: "promo", label: promoLabel(promo.promo), amount: promo.amount });
    else if (promo) notes.push(`Voucher ${v.voucher.code} menggantikan promo "${promo.promo.name}"`);
    discounts.push({ kind: "voucher", label: `Voucher ${v.voucher.code}`, amount: v.amount, code: v.voucher.code });
  } else if (promo) discounts.push({ kind: "promo", label: promoLabel(promo.promo), amount: promo.amount });

  // Cap the running discounts at the gross so nothing goes negative.
  let left = itemsGross;
  for (const d of discounts) {
    d.amount = Math.min(d.amount, left);
    left -= d.amount;
  }
  const manual = Math.min(Math.max(0, Math.round(input.manualDiscount ?? 0)), left);
  if (manual > 0) {
    discounts.push({ kind: "manual", label: "Diskon kasir", amount: manual });
    left -= manual;
  }

  const loyalty = loyaltyOf(db);
  let pointsRedeemed = 0;
  if (input.redeemPoints && input.redeemPoints > 0) {
    if (!Number.isSafeInteger(input.redeemPoints)) throw new Error("Jumlah poin tidak valid");
    if (!loyalty.enabled) throw new Error("Program poin belum aktif");
    if (!input.customerId) throw new Error("Pilih pelanggan untuk menukar poin");
    const balance = pointsBalance(db, input.customerId, input.excludeOrderId);
    if (input.redeemPoints > balance) throw new Error(`Poin tidak cukup (saldo ${balance})`);
    const maxValue = Math.floor((left * loyalty.maxRedeemPercent) / 100);
    const maxPoints = loyalty.pointValue > 0 ? Math.floor(maxValue / loyalty.pointValue) : 0;
    if (input.redeemPoints > maxPoints) throw new Error(`Maksimal ${maxPoints} poin untuk transaksi ini (${loyalty.maxRedeemPercent}% dari belanja)`);
    pointsRedeemed = input.redeemPoints;
    const value = pointsRedeemed * loyalty.pointValue;
    discounts.push({ kind: "points", label: `Tukar ${pointsRedeemed} poin`, amount: value });
    left -= value;
  }

  const net = left;
  const tax = taxFor(db, net);
  const subtotal = tax ? tax.dpp : net;
  const pointsEarned = input.customerId ? pointsFor(subtotal, loyalty) : 0;
  return { lines, itemsGross, discounts, discountTotal: itemsGross - net, net, tax, subtotal, goods: goodsTotal(net, tax), pointsEarned, pointsRedeemed, voucherCode, priceOverride, notes };
}

export type ApplyInput = Omit<CheckoutInput, "lines"> & {
  phone?: string;
  name: string;
  address?: string;
  city?: string;
  /** Manual orders: the item prices typed in the form are the given prices (kept only with allowOverride). */
  useItemPrices?: boolean;
  /** POS: price overrides per SKU (kept only with allowOverride). */
  prices?: Record<string, number>;
};

/**
 * Apply the engine to an order being created (manual or POS), inside the same write: links or creates the
 * customer by phone, re-prices the items, records discounts, points and PPN, and sets subtotal/total.
 * Order.subtotal = net revenue (DPP when PKP), Order.total = goods (incl. PPN) + shipping.
 */
export function applyCheckout(db: DB, order: Order, input: ApplyInput) {
  const customer = matchOrCreateCustomer(db, { customerId: input.customerId, name: input.name, phone: input.phone, address: input.address, city: input.city });
  const priced = priceCart(db, {
    ...input,
    customerId: customer?.id,
    lines: order.items.filter((i) => i.sku).map((i) => ({ sku: i.sku!, qty: i.qty, price: input.useItemPrices ? i.price : input.prices?.[i.sku!] })),
  });
  order.items = priced.lines.map((l) => ({ listingId: "", sku: l.sku, name: l.name, qty: l.qty, price: l.price }));
  const sales: OrderSales = { itemsGross: priced.itemsGross, discounts: priced.discounts };
  if (customer) sales.customerId = customer.id;
  if (priced.voucherCode) sales.voucherCode = priced.voucherCode;
  if (priced.pointsEarned) sales.pointsEarned = priced.pointsEarned;
  if (priced.pointsRedeemed) sales.pointsRedeemed = priced.pointsRedeemed;
  if (priced.tax) sales.tax = priced.tax;
  if (priced.priceOverride) sales.priceOverride = true;
  order.sales = sales;
  order.subtotal = priced.subtotal;
  order.total = priced.goods + order.shippingFee;
  return priced;
}

/** Discount total of an order: engine discounts, else the legacy POS cart discount. */
export function orderDiscountTotal(o: Order) {
  if (o.sales) return o.sales.discounts.reduce((a, d) => a + d.amount, 0);
  return o.pos?.discount ?? 0;
}

/** Customers for pickers: id, name, masked or full phone, group and pricelist name. */
export function customerOptions(db: DB, full: boolean) {
  const groups = new Map(salesList(db, "groups").map((g) => [g.id, g]));
  const pls = new Map(salesList(db, "pricelists").map((p) => [p.id, p.name]));
  return salesList(db, "customers")
    .map((c) => {
      const g = c.groupId ? groups.get(c.groupId) : undefined;
      const phone = c.phone ? (full ? `0${c.phone.slice(2)}` : `${c.phone.slice(0, 2) === "62" ? "0" + c.phone.slice(2, 5) : c.phone.slice(0, 4)}…${c.phone.slice(-3)}`) : "";
      return { id: c.id, name: c.name, phone, group: g?.name ?? "", pricelist: g?.pricelistId ? (pls.get(g.pricelistId) ?? "") : "" };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
