import "server-only";
import { newId, writeDB } from "../db";
import { setStatus, syncStock } from "../erp";
import { dayKey } from "../format";
import { mergeLines, physicalLines } from "../inventory/bundles";
import { expiredQty } from "../inventory/lots";
import { nextNumber } from "../inventory/store";
import type { DB, Order } from "../types";
import { marketplaceKey, validateAddress, validateCustomer, type CustomerInput } from "./customers";
import { activeInvoices, draftInvoice, orderFullyPaid, validatePayment } from "./invoices";
import { validatePromo, validateVoucher, type VoucherInput } from "./loyalty";
import { validatePricelist } from "./pricelists";
import { buildQuote, orderFromQuote, quoteView, type QuoteInput } from "./quotes";
import { customersOf, groupsOf, invoicesOf, pricelistsOf, promosOf, quotesOf, vouchersOf } from "./store";
import { validateTaxSettings } from "./tax";
import type { Invoice, LoyaltySettings, PricelistRule, Promo, PromoInput } from "./types";

// Writes for the sales features. Every function runs inside writeDB on the current tenant (lib/tenant.ts);
// permission checks happen in the server actions (app/sales-actions.ts) before these are called.

const today = () => dayKey(new Date());

function customer(db: DB, id: string) {
  const c = customersOf(db).find((x) => x.id === id);
  if (!c) throw new Error("Pelanggan tidak ditemukan");
  return c;
}

// ---- Customers -------------------------------------------------------------

export function saveCustomer(input: CustomerInput, id?: string) {
  return writeDB((db) => {
    const v = validateCustomer(db, input, id);
    if (id) {
      const c = customer(db, id);
      Object.assign(c, v);
      if (v.termsDays === undefined) delete c.termsDays;
      if (!v.npwp) delete c.npwp;
      return c.id;
    }
    const c = { id: newId("cu"), ...v, addresses: [], createdAt: new Date().toISOString() };
    if (c.termsDays === undefined) delete c.termsDays;
    if (!c.npwp) delete c.npwp;
    customersOf(db).push(c);
    return c.id;
  });
}

export function deleteCustomer(id: string) {
  writeDB((db) => {
    customer(db, id);
    if (db.orders.some((o) => o.sales?.customerId === id) || invoicesOf(db).some((i) => i.customerId === id) || quotesOf(db).some((q) => q.customerId === id)) {
      throw new Error("Pelanggan ini punya riwayat pesanan, penawaran atau faktur, jadi tidak bisa dihapus");
    }
    db.sales!.customers = customersOf(db).filter((c) => c.id !== id);
  });
}

export function addAddress(customerId: string, input: Parameters<typeof validateAddress>[0]) {
  writeDB((db) => {
    const c = customer(db, customerId);
    if (c.addresses.length >= 10) throw new Error("Maksimal 10 alamat");
    c.addresses.push({ id: newId("ad"), ...validateAddress(input) });
  });
}

export function removeAddress(customerId: string, addressId: string) {
  writeDB((db) => {
    const c = customer(db, customerId);
    c.addresses = c.addresses.filter((a) => a.id !== addressId);
  });
}

/** Link a marketplace buyer identity (masked name the order carries) to a customer. */
export function linkMarketplaceBuyer(customerId: string, key: string) {
  writeDB((db) => {
    const c = customer(db, customerId);
    if (!db.orders.some((o) => o.storeId !== "manual" && marketplaceKey(o) === key)) throw new Error("Pembeli marketplace tidak ditemukan");
    const owner = customersOf(db).find((x) => x.marketplaceIds?.includes(key));
    if (owner && owner.id !== c.id) throw new Error(`Pembeli ini sudah ditautkan ke ${owner.name}`);
    c.marketplaceIds = [...new Set([...(c.marketplaceIds ?? []), key])];
  });
}

export function unlinkMarketplaceBuyer(customerId: string, key: string) {
  writeDB((db) => {
    const c = customer(db, customerId);
    c.marketplaceIds = (c.marketplaceIds ?? []).filter((k) => k !== key);
  });
}

export function adjustPoints(customerId: string, delta: number, note: string, by: string) {
  if (!Number.isSafeInteger(delta) || delta === 0 || Math.abs(delta) > 1_000_000) throw new Error("Jumlah poin tidak valid");
  if (!note.trim()) throw new Error("Tulis alasan penyesuaian poin");
  writeDB((db) => {
    const c = customer(db, customerId);
    (c.pointAdjustments ??= []).push({ id: newId("pt"), at: new Date().toISOString(), delta, note: note.trim().slice(0, 200), by });
  });
}

// ---- Groups, pricelists ----------------------------------------------------

export function saveGroup(input: { name: string; pricelistId: string; termsDays: number }, id?: string) {
  writeDB((db) => {
    const name = input.name.trim();
    if (!name || name.length > 40) throw new Error("Nama grup 1–40 karakter");
    if (!Number.isSafeInteger(input.termsDays) || input.termsDays < 0 || input.termsDays > 180) throw new Error("Tempo 0–180 hari");
    const pricelistId = input.pricelistId || null;
    if (pricelistId && !pricelistsOf(db).some((p) => p.id === pricelistId)) throw new Error("Daftar harga tidak ditemukan");
    const groups = groupsOf(db);
    if (groups.some((g) => g.name.toLowerCase() === name.toLowerCase() && g.id !== id)) throw new Error(`Grup "${name}" sudah ada`);
    if (id) {
      const g = groups.find((x) => x.id === id);
      if (!g) throw new Error("Grup tidak ditemukan");
      Object.assign(g, { name, pricelistId, termsDays: input.termsDays });
    } else groups.push({ id: newId("cg"), name, pricelistId, termsDays: input.termsDays });
  });
}

export function deleteGroup(id: string) {
  writeDB((db) => {
    if (customersOf(db).some((c) => c.groupId === id)) throw new Error("Masih ada pelanggan di grup ini. Pindahkan dulu.");
    db.sales!.groups = groupsOf(db).filter((g) => g.id !== id);
  });
}

export function savePricelist(input: { name: string; defaultPercent: number; rules: PricelistRule[] }, id?: string) {
  return writeDB((db) => {
    const v = validatePricelist(db, input);
    const list = pricelistsOf(db);
    if (id) {
      const p = list.find((x) => x.id === id);
      if (!p) throw new Error("Daftar harga tidak ditemukan");
      Object.assign(p, v);
      return p.id;
    }
    const p = { id: newId("pl"), ...v };
    list.push(p);
    return p.id;
  });
}

export function deletePricelist(id: string) {
  writeDB((db) => {
    if (groupsOf(db).some((g) => g.pricelistId === id)) throw new Error("Daftar harga ini masih dipakai grup pelanggan");
    db.sales!.pricelists = pricelistsOf(db).filter((p) => p.id !== id);
  });
}

// ---- Vouchers, promos, loyalty, tax ----------------------------------------

export function saveVoucher(input: VoucherInput, id?: string) {
  writeDB((db) => {
    const v = validateVoucher(db, input, id);
    const list = vouchersOf(db);
    if (id) {
      const cur = list.find((x) => x.id === id);
      if (!cur) throw new Error("Voucher tidak ditemukan");
      Object.assign(cur, v);
    } else list.push({ id: newId("vc"), ...v, createdAt: new Date().toISOString() });
  });
}

export function toggleVoucher(id: string) {
  return writeDB((db) => {
    const v = vouchersOf(db).find((x) => x.id === id);
    if (!v) throw new Error("Voucher tidak ditemukan");
    v.active = !v.active;
    return v.active;
  });
}

export function savePromo(input: PromoInput) {
  writeDB((db) => {
    promosOf(db).push({ id: newId("pr"), ...validatePromo(db, input) } as Promo);
  });
}

export function togglePromo(id: string) {
  return writeDB((db) => {
    const p = promosOf(db).find((x) => x.id === id);
    if (!p) throw new Error("Promo tidak ditemukan");
    p.active = !p.active;
    return p.active;
  });
}

export function deletePromo(id: string) {
  writeDB((db) => {
    db.sales!.promos = promosOf(db).filter((p) => p.id !== id);
  });
}

export function saveLoyalty(s: LoyaltySettings) {
  if (!Number.isSafeInteger(s.rpPerPoint) || s.rpPerPoint < 100) throw new Error("Rupiah per poin minimal 100");
  if (!Number.isSafeInteger(s.pointValue) || s.pointValue < 1) throw new Error("Nilai poin minimal Rp1");
  if (!Number.isSafeInteger(s.maxRedeemPercent) || s.maxRedeemPercent < 1 || s.maxRedeemPercent > 100) throw new Error("Batas tukar poin 1–100%");
  writeDB((db) => {
    (db.sales ??= {}).loyalty = s;
  });
}

export function saveTaxSettings(input: Parameters<typeof validateTaxSettings>[0]) {
  const v = validateTaxSettings(input);
  writeDB((db) => {
    (db.sales ??= {}).tax = v;
  });
}

/** PPN masukan on a PO: its unit costs include PPN at `rate` percent (0 removes it). */
export function setPoTax(poId: string, rate: number, taxInvoiceNo: string) {
  if (!Number.isFinite(rate) || rate < 0 || rate > 50) throw new Error("Tarif PPN 0–50%");
  writeDB((db) => {
    const po = (db.purchaseOrders ?? []).find((p) => p.id === poId);
    if (!po) throw new Error("PO tidak ditemukan");
    if (rate > 0) po.ppnRate = rate;
    else delete po.ppnRate;
    const no = taxInvoiceNo.trim().slice(0, 40);
    if (no) po.taxInvoiceNo = no;
    else delete po.taxInvoiceNo;
  });
}

// ---- Quotes ----------------------------------------------------------------

export function createQuote(input: QuoteInput, opts: { allowOverride: boolean; by: string }) {
  return writeDB((db) => {
    const v = buildQuote(db, input, { allowOverride: opts.allowOverride, today: today() });
    const list = quotesOf(db);
    const { override: _o, tax, ...rest } = v;
    void _o;
    const q = { id: newId("qt"), number: nextNumber(list.map((x) => x.number), "QT"), createdAt: new Date().toISOString(), status: "draft" as const, ...rest, ...(tax ? { tax } : {}), createdBy: opts.by };
    list.push(q);
    return q.id;
  });
}

function quote(db: DB, id: string) {
  const q = quotesOf(db).find((x) => x.id === id);
  if (!q) throw new Error("Penawaran tidak ditemukan");
  return q;
}

export function markQuoteSent(id: string, via: "whatsapp" | "email" | "manual") {
  writeDB((db) => {
    const q = quote(db, id);
    if (q.status === "converted" || q.status === "cancelled") throw new Error("Penawaran ini sudah ditutup");
    q.status = "sent";
    q.sentAt = new Date().toISOString();
    q.sentVia = via;
  });
}

export function cancelQuote(id: string) {
  writeDB((db) => {
    const q = quote(db, id);
    if (q.status === "converted") throw new Error("Penawaran sudah jadi pesanan: batalkan pesanannya");
    q.status = "cancelled";
  });
}

/** Turn a quote into a manual order and reserve its stock (same path as a paid manual order). */
export async function convertQuote(id: string) {
  const r = writeDB((db) => {
    const q = quote(db, id);
    const view = quoteView(q, today());
    if (view === "converted") throw new Error("Penawaran ini sudah jadi pesanan");
    if (view === "cancelled") throw new Error("Penawaran ini dibatalkan");
    if (view === "expired") throw new Error("Penawaran sudah kedaluwarsa. Buat penawaran baru dengan harga terkini.");
    for (const [sku, qty] of mergeLines(physicalLines(db, q.lines))) {
      const row = db.stock.find((s) => s.sku === sku && s.warehouseId === q.warehouseId);
      const free = row ? row.onHand - row.reserved - expiredQty(db, sku, q.warehouseId) : 0;
      if (free < qty) throw new Error(`Stok ${sku} di gudang tinggal ${Math.max(0, free)}, perlu ${qty}`);
    }
    const order = orderFromQuote(db, q, newId("od"));
    db.orders.push(order);
    const changed = setStatus(db, order, "to_process");
    q.status = "converted";
    q.orderId = order.id;
    return { orderId: order.id, number: order.externalOrderId, changed };
  });
  if (r.changed.length) await syncStock(r.changed);
  return r;
}

// ---- Invoices --------------------------------------------------------------

function pushInvoice(db: DB, o: Order, picks: { line: number; qty: number }[], opts: { includeShipping: boolean; issueDate?: string; by: string }): Invoice {
  if (o.status === "cancelled") throw new Error("Pesanan dibatalkan tidak bisa ditagih");
  if (o.storeId !== "manual" && o.source !== "manual") throw new Error("Pesanan marketplace ditagih oleh marketplace");
  const issueDate = opts.issueDate || today();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(issueDate)) throw new Error("Tanggal faktur tidak valid");
  const d = draftInvoice(db, o, picks, { includeShipping: opts.includeShipping, issueDate });
  const list = invoicesOf(db);
  const c = d.customerId ? customersOf(db).find((x) => x.id === d.customerId) : undefined;
  const inv: Invoice = {
    id: newId("iv"),
    number: nextNumber(list.map((x) => x.number), "INV"),
    customerId: d.customerId,
    customerName: c?.name ?? o.buyerName,
    orderId: o.id,
    issueDate,
    dueDate: d.dueDate,
    lines: d.lines,
    gross: d.gross,
    discount: d.discount,
    shippingFee: d.shippingFee,
    dpp: d.dpp,
    ppn: d.ppn,
    total: d.total,
    payments: [],
    createdAt: new Date().toISOString(),
    createdBy: opts.by,
  };
  list.push(inv);
  return inv;
}

export function createInvoice(orderId: string, picks: { line: number; qty: number }[], opts: { includeShipping: boolean; issueDate?: string; by: string }) {
  return writeDB((db) => {
    const o = db.orders.find((x) => x.id === orderId);
    if (!o) throw new Error("Pesanan tidak ditemukan");
    return pushInvoice(db, o, picks, opts);
  });
}

/** Invoice everything still open on an order (used for repair orders). */
export function invoiceAll(db: DB, o: Order, by: string) {
  const picks = o.items.map((it, i) => ({ line: i, qty: it.qty })).map((p) => ({ ...p, qty: p.qty - activeInvoices(db, o.id).reduce((a, inv) => a + inv.lines.filter((l) => l.orderLine === p.line).reduce((b, l) => b + l.qty, 0), 0) }));
  return pushInvoice(db, o, picks, { includeShipping: true, by });
}

export function recordInvoicePayment(invoiceId: string, input: { amount: number; date: string; method: string; kind: string; reference: string; note: string }, by: string) {
  return writeDB((db) => {
    const inv = invoicesOf(db).find((x) => x.id === invoiceId);
    if (!inv) throw new Error("Faktur tidak ditemukan");
    const v = validatePayment(inv, input);
    inv.payments.push({ id: newId("ip"), ...v, reference: input.reference.trim().slice(0, 60), note: input.note.trim().slice(0, 200), createdAt: new Date().toISOString(), createdBy: by });
    const o = db.orders.find((x) => x.id === inv.orderId);
    if (o && orderFullyPaid(db, o)) o.paymentStatus = "paid";
    return inv.total - inv.payments.reduce((a, p) => a + p.amount, 0);
  });
}

export function voidInvoice(invoiceId: string) {
  writeDB((db) => {
    const inv = invoicesOf(db).find((x) => x.id === invoiceId);
    if (!inv) throw new Error("Faktur tidak ditemukan");
    if (inv.voidedAt) throw new Error("Faktur sudah dibatalkan");
    if (inv.payments.length) throw new Error("Faktur yang sudah ada pembayarannya tidak bisa dibatalkan");
    inv.voidedAt = new Date().toISOString();
  });
}
