// Quotations (penawaran) for B2B/reseller customers (pure): totals, validation, the WhatsApp/email text,
// and the order a quote converts into.
import { dateOnly, rupiah } from "../format";
import { MANUAL_STORE_ID, nextNumber as dailyNumber, isManual } from "../fulfilment/common";
import type { DB, Order } from "../types";
import { addDays } from "./invoices";
import { pricelistOfCustomer, resolvePrice } from "./pricelists";
import { salesList, taxOf } from "./store";
import { computeTax, goodsTotal } from "./tax";
import type { Quote, QuoteStatus, SalesLine, TaxBreakdown } from "./types";

export type QuoteView = QuoteStatus | "expired";
export const QUOTE_STATUS_LABEL: Record<QuoteView, string> = { draft: "Draft", sent: "Terkirim", converted: "Jadi pesanan", cancelled: "Dibatalkan", expired: "Kedaluwarsa" };
export const QUOTE_STATUS_TONE: Record<QuoteView, string> = {
  draft: "bg-surface-3 text-neutral-strong",
  sent: "bg-info-soft text-info",
  converted: "bg-success-soft text-success",
  cancelled: "bg-surface-3 text-neutral-strong",
  expired: "bg-warning-soft text-warning",
};

/** Status shown: an open quote past its validity date is expired. */
export const quoteView = (q: Quote, today: string): QuoteView => ((q.status === "draft" || q.status === "sent") && today > q.validUntil ? "expired" : q.status);

export function quoteTotals(q: Pick<Quote, "lines" | "discount" | "shippingFee">, tax?: Pick<TaxBreakdown, "rate" | "inclusive">) {
  const gross = q.lines.reduce((a, l) => a + l.qty * l.price, 0);
  const net = Math.max(0, gross - q.discount);
  const t = tax ? computeTax(net, tax) : undefined;
  const subtotal = t ? t.dpp : net;
  return { gross, discount: Math.min(q.discount, gross), net, tax: t, subtotal, total: goodsTotal(net, t) + q.shippingFee };
}

export type QuoteInput = { customerId: string; lines: { sku: string; qty: number; price?: number }[]; discount: number; shippingFee: number; validUntil: string; warehouseId: string; note: string };

/**
 * Validated quote fields. Prices come from the customer's pricelist; a different price is kept only when
 * the user may override prices (Owner/Admin).
 */
export function buildQuote(db: DB, input: QuoteInput, opts: { allowOverride: boolean; today: string }) {
  const customer = salesList(db, "customers").find((c) => c.id === input.customerId);
  if (!customer) throw new Error("Pilih pelanggan");
  if (!db.warehouses.some((w) => w.id === input.warehouseId)) throw new Error("Gudang tidak ditemukan");
  if (!input.lines.length) throw new Error("Tambahkan minimal satu produk");
  const pl = pricelistOfCustomer(db, customer.id);
  const merged = new Map<string, { sku: string; qty: number; price?: number }>();
  for (const l of input.lines) {
    if (!Number.isSafeInteger(l.qty) || l.qty < 1) throw new Error(`Jumlah ${l.sku} tidak valid`);
    const cur = merged.get(l.sku);
    if (cur) cur.qty += l.qty;
    else merged.set(l.sku, { ...l });
  }
  let override = false;
  const lines: SalesLine[] = [...merged.values()].map((l) => {
    const r = resolvePrice(db, l.sku, l.qty, pl);
    const name = db.products.find((p) => p.sku === l.sku)!.name;
    if (l.price !== undefined && l.price !== r.price && opts.allowOverride) {
      if (!Number.isSafeInteger(l.price) || l.price < 0) throw new Error(`Harga ${l.sku} tidak valid`);
      override = true;
      return { sku: l.sku, name, qty: l.qty, price: l.price };
    }
    return { sku: l.sku, name, qty: l.qty, price: r.price };
  });
  if (!Number.isSafeInteger(input.discount) || input.discount < 0) throw new Error("Diskon tidak valid");
  if (input.discount > 0 && !opts.allowOverride) throw new Error("Hanya Owner/Admin yang boleh memberi diskon tambahan");
  if (!Number.isSafeInteger(input.shippingFee) || input.shippingFee < 0) throw new Error("Ongkir tidak valid");
  const validUntil = input.validUntil || addDays(opts.today, 14);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(validUntil)) throw new Error("Tanggal berlaku tidak valid");
  if (validUntil < opts.today) throw new Error("Tanggal berlaku sudah lewat");
  const gross = lines.reduce((a, l) => a + l.qty * l.price, 0);
  if (input.discount > gross) throw new Error("Diskon melebihi total");
  const s = taxOf(db);
  const totals = quoteTotals({ lines, discount: input.discount, shippingFee: input.shippingFee }, s.pkp ? s : undefined);
  return { customerId: customer.id, lines, discount: input.discount, shippingFee: input.shippingFee, validUntil, warehouseId: input.warehouseId, note: input.note.trim().slice(0, 500), tax: totals.tax, override };
}

/** The manual order a quote converts into (status unpaid; the caller reserves stock through setStatus). */
export function orderFromQuote(db: DB, q: Quote, id: string, now = new Date()): Order {
  const c = salesList(db, "customers").find((x) => x.id === q.customerId);
  const addr = c?.addresses[0];
  const t = quoteTotals(q, q.tax);
  return {
    id,
    storeId: MANUAL_STORE_ID,
    source: "manual",
    salesChannel: "lainnya",
    externalOrderId: dailyNumber("MNL", db.orders.filter(isManual).map((x) => x.externalOrderId), now),
    createdAt: now.toISOString(),
    buyerName: c?.name ?? "Pelanggan",
    buyerPhone: addr?.phone ? `0${addr.phone.slice(2)}` : c?.phone ? `0${c.phone.slice(2)}` : "",
    buyerAddress: addr?.address ?? "",
    buyerCity: addr?.city || "-",
    items: q.lines.map((l) => ({ listingId: "", sku: l.sku, name: l.name, qty: l.qty, price: l.price })),
    subtotal: t.subtotal,
    shippingFee: q.shippingFee,
    platformFee: 0,
    total: t.total,
    status: "unpaid",
    courier: "Kurir toko",
    trackingNo: null,
    warehouseId: q.warehouseId,
    stockReserved: false,
    stockDeducted: false,
    paymentStatus: "unpaid",
    tags: [],
    notes: [{ id: `nt_${id}`, at: now.toISOString(), author: "Sistem", text: `Dari penawaran ${q.number}` }],
    sales: {
      customerId: q.customerId,
      itemsGross: t.gross,
      discounts: t.discount > 0 ? [{ kind: "manual", label: `Diskon penawaran ${q.number}`, amount: t.discount }] : [],
      ...(t.tax ? { tax: t.tax } : {}),
      quoteId: q.id,
    },
  };
}

const plain = (s: string) => s.replace(/[  ]/g, " ");

export function quoteMessage(db: DB, q: Quote, business: string) {
  const c = salesList(db, "customers").find((x) => x.id === q.customerId);
  const t = quoteTotals(q, q.tax);
  const out = [
    `Halo ${c?.name ?? ""},`.replace(" ,", ","),
    "",
    `Penawaran ${q.number} dari ${business}:`,
    ...q.lines.map((l, i) => `${i + 1}. ${l.name} (${l.sku}) x ${l.qty} @ ${rupiah(l.price)} = ${rupiah(l.qty * l.price)}`),
    "",
    t.discount ? `Diskon: -${rupiah(t.discount)}` : null,
    t.tax ? `DPP ${rupiah(t.tax.dpp)}, PPN ${t.tax.rate}% ${rupiah(t.tax.ppn)}${t.tax.inclusive ? " (sudah termasuk)" : ""}` : null,
    q.shippingFee ? `Ongkir: ${rupiah(q.shippingFee)}` : null,
    `Total: ${rupiah(t.total)}`,
    `Berlaku sampai ${dateOnly(`${q.validUntil}T12:00:00+07:00`)}.`,
    q.note ? `Catatan: ${q.note}` : null,
    "",
    "Balas pesan ini untuk konfirmasi pesanan. Terima kasih.",
  ].filter((l): l is string => l !== null);
  return plain(out.join("\n"));
}
