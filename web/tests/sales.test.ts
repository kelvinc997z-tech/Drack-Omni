import { beforeEach, describe, expect, it } from "vitest";
import { buildPnl } from "@/lib/finance/pnl";
import { dayKey } from "@/lib/format";
import { maskPhone, matchOrCreateCustomer, phoneKey } from "@/lib/sales/customers";
import { priceCart } from "@/lib/sales/checkout";
import { addDays, draftInvoice, invoiceStatus, outstandingOf } from "@/lib/sales/invoices";
import { pointsBalance, pointsFor, promoDiscount } from "@/lib/sales/loyalty";
import { pricelistOfCustomer, resolvePrice, validatePricelist } from "@/lib/sales/pricelists";
import { agingSummary, bucketOf, receivableRows, uninvoiced } from "@/lib/sales/receivables";
import { salesList, taxOf } from "@/lib/sales/store";
import { computeTax, taxCsv, taxReport, validateTaxSettings } from "@/lib/sales/tax";
import type { DB } from "@/lib/types";
import { expectInvariants, freshApp, rowOf, type App } from "./helpers";

let app: App;
let svc: typeof import("@/lib/sales/service");
let fin: typeof import("@/lib/finance/service");
let orders: typeof import("@/lib/fulfilment/orders");
let rep: typeof import("@/lib/service/service");
const today = () => dayKey(new Date());

beforeEach(async () => {
  app = await freshApp();
  svc = await import("@/lib/sales/service");
  fin = await import("@/lib/finance/service");
  orders = await import("@/lib/fulfilment/orders");
  rep = await import("@/lib/service/service");
});

const setTax = (pkp: boolean, inclusive = true, rate = 11) => svc.saveTaxSettings({ pkp, npwp: "0123456789012345", rate, inclusive });
const sale = (lines: { sku: string; qty: number }[], o: Partial<Parameters<typeof fin.posCheckout>[0]> = {}) =>
  fin.posCheckout({ warehouseId: "wh_jkt", lines, discount: 0, payment: "qris", cashReceived: 0, customer: "", ...o }, "Kasir");
const order = (db: DB, id: string) => db.orders.find((o) => o.id === id)!;

describe("customers: matching by phone", () => {
  it("normalizes formats and matches the same customer", () => {
    expect(phoneKey("0812-3456-7781")).toBe("6281234567781");
    expect(phoneKey("+62 812 3456 7781")).toBe("6281234567781");
    expect(phoneKey("abc")).toBeNull();
    expect(phoneKey("")).toBeNull();
    app.dbm.writeDB((db) => {
      expect(matchOrCreateCustomer(db, { name: "X", phone: "+62 812-3456-7781" })!.id).toBe("cu_ratna");
      expect(matchOrCreateCustomer(db, { name: "Budi" })).toBeNull();
      expect(matchOrCreateCustomer(db, { name: "Budi", phone: "12" })).toBeNull();
      const n = salesList(db, "customers").length;
      const c = matchOrCreateCustomer(db, { name: "Budi Baru", phone: "0813-0000-1111", address: "Jl. Mawar 1", city: "Bogor" })!;
      expect(c).toMatchObject({ name: "Budi Baru", phone: "6281300001111", addresses: [expect.objectContaining({ address: "Jl. Mawar 1", city: "Bogor" })] });
      expect(salesList(db, "customers")).toHaveLength(n + 1);
      expect(matchOrCreateCustomer(db, { name: "Beda nama", phone: "081300001111", address: "jl. mawar 1" })!.id).toBe(c.id);
      expect(c.addresses).toHaveLength(1);
      expect(() => matchOrCreateCustomer(db, { customerId: "cu_nope", name: "x" })).toThrow(/tidak ditemukan/);
    });
  });

  it("manual orders and POS sales link or create the customer", async () => {
    const o = await orders.createManualOrder({ buyerName: "Ratna", buyerPhone: "0812 3456 7781", buyerAddress: "Jl. Baru 5", buyerCity: "Jakarta", salesChannel: "whatsapp", warehouseId: "wh_jkt", courier: "JNE", shippingFee: 10000, paymentStatus: "paid", items: [{ sku: "TAS-TOTE-CNV", qty: 1, price: 75000 }] });
    expect(o.sales?.customerId).toBe("cu_ratna");
    const id = await sale([{ sku: "TAS-TOTE-CNV", qty: 1 }], { customer: "Pembeli Baru", sales: { phone: "0856-7777-8888" } });
    const cid = order(app.db(), id).sales!.customerId!;
    expect(salesList(app.db(), "customers").find((c) => c.id === cid)).toMatchObject({ name: "Pembeli Baru", phone: "6285677778888" });
    const anon = await sale([{ sku: "TAS-TOTE-CNV", qty: 1 }]);
    expect(order(app.db(), anon).sales?.customerId).toBeUndefined();
  });

  it("masks phone numbers for roles without customer access", () => {
    expect(maskPhone("6281234567781")).toBe("0812-****-7781");
    expect(maskPhone("")).toBe("");
  });
});

describe("pricelists", () => {
  it("resolves fixed prices, percent rules, tiers and the default percent", () => {
    const db = app.db();
    const pl = pricelistOfCustomer(db, "cu_ratna");
    expect(pl?.id).toBe("pl_reseller");
    expect(resolvePrice(db, "HIJ-VOAL-MOCCA", 1, pl)).toMatchObject({ price: 38000, source: "pricelist" });
    expect(resolvePrice(db, "HIJ-VOAL-MOCCA", 11, pl).price).toBe(38000);
    expect(resolvePrice(db, "HIJ-VOAL-MOCCA", 12, pl).price).toBe(34000);
    expect(resolvePrice(db, "GMS-RAYON-SAGE", 5, pl).price).toBe(140000);
    expect(resolvePrice(db, "GMS-RAYON-SAGE", 6, pl).price).toBe(132000);
    expect(resolvePrice(db, "TAS-TOTE-CNV", 1, pl).price).toBe(67500);
    expect(resolvePrice(db, "TAS-TOTE-CNV", 1, undefined)).toMatchObject({ price: 75000, source: "base" });
    expect(pricelistOfCustomer(db, "cu_dimas")).toBeUndefined();
  });

  it("validates rules", () => {
    const db = app.db();
    expect(() => validatePricelist(db, { name: "", defaultPercent: 0, rules: [] })).toThrow(/Nama/);
    expect(() => validatePricelist(db, { name: "X", defaultPercent: 100, rules: [] })).toThrow(/Diskon umum/);
    expect(() => validatePricelist(db, { name: "X", defaultPercent: 0, rules: [{ sku: "NOPE", kind: "fixed", value: 1, minQty: 1 }] })).toThrow(/tidak ditemukan/);
    expect(() => validatePricelist(db, { name: "X", defaultPercent: 0, rules: [{ sku: "TAS-TOTE-CNV", kind: "percent", value: 120, minQty: 1 }] })).toThrow(/Diskon/);
    expect(() => validatePricelist(db, { name: "X", defaultPercent: 0, rules: [{ sku: "TAS-TOTE-CNV", kind: "fixed", value: 1, minQty: 2 }, { sku: "TAS-TOTE-CNV", kind: "fixed", value: 2, minQty: 2 }] })).toThrow(/ganda/);
  });

  it("applies in POS and manual orders; only Owner/Admin may override", async () => {
    const id = await sale([{ sku: "HIJ-VOAL-MOCCA", qty: 12 }], { sales: { customerId: "cu_ratna", prices: { "HIJ-VOAL-MOCCA": 1000 } } });
    expect(order(app.db(), id).items[0]!.price).toBe(34000);
    expect(order(app.db(), id).subtotal).toBe(12 * 34000);
    const id2 = await sale([{ sku: "HIJ-VOAL-MOCCA", qty: 1 }], { sales: { customerId: "cu_ratna", prices: { "HIJ-VOAL-MOCCA": 30000 }, allowOverride: true } });
    expect(order(app.db(), id2).items[0]!.price).toBe(30000);
    expect(order(app.db(), id2).sales?.priceOverride).toBe(true);
    const o = await orders.createManualOrder({ buyerName: "Ratna", buyerPhone: "", buyerAddress: "", buyerCity: "", salesChannel: "whatsapp", warehouseId: "wh_jkt", courier: "", shippingFee: 0, paymentStatus: "paid", items: [{ sku: "GMS-RAYON-SAGE", qty: 1, price: 999 }], sales: { customerId: "cu_ratna", allowOverride: false } });
    expect(o.items[0]!.price).toBe(140000);
  });
});

describe("loyalty points", () => {
  it("earns on the net amount, redeems with limits, and returns points on cancel", async () => {
    expect(pointsFor(99999, { enabled: true, rpPerPoint: 10000, pointValue: 100, maxRedeemPercent: 50 })).toBe(9);
    expect(pointsFor(99999, { enabled: false, rpPerPoint: 10000, pointValue: 100, maxRedeemPercent: 50 })).toBe(0);
    const start = pointsBalance(app.db(), "cu_wulan");
    const id = await sale([{ sku: "TAS-TOTE-CNV", qty: 2 }], { sales: { customerId: "cu_wulan" } });
    expect(order(app.db(), id).sales?.pointsEarned).toBe(15);
    expect(pointsBalance(app.db(), "cu_wulan")).toBe(start + 15);
    await expect(sale([{ sku: "TAS-TOTE-CNV", qty: 1 }], { sales: { customerId: "cu_wulan", redeemPoints: start + 16 } })).rejects.toThrow(/tidak cukup/);
    // 50% of 75.000 = 37.500 → at most 375 points; the balance caps first here.
    await expect(sale([{ sku: "TAS-TOTE-CNV", qty: 1 }], { sales: { redeemPoints: 10 } })).rejects.toThrow(/pelanggan/);
    const r = await sale([{ sku: "TAS-TOTE-CNV", qty: 1 }], { sales: { customerId: "cu_wulan", redeemPoints: 20 } });
    const o = order(app.db(), r);
    expect(o.sales?.discounts).toContainEqual(expect.objectContaining({ kind: "points", amount: 2000 }));
    expect(o.subtotal).toBe(73000);
    expect(o.sales?.pointsEarned).toBe(7);
    expect(pointsBalance(app.db(), "cu_wulan")).toBe(start + 15 - 20 + 7);
    app.dbm.writeDB((db) => (order(db, r).status = "cancelled"));
    expect(pointsBalance(app.db(), "cu_wulan")).toBe(start + 15);
  });

  it("caps redemption at the max percent", () => {
    app.dbm.writeDB((db) => salesList(db, "customers").find((c) => c.id === "cu_wulan")!.pointAdjustments!.push({ id: "x", at: "", delta: 10000, note: "", by: "" }));
    expect(() => priceCart(app.db(), { customerId: "cu_wulan", lines: [{ sku: "TAS-TOTE-CNV", qty: 1 }], redeemPoints: 376 })).toThrow(/Maksimal 375 poin/);
    expect(priceCart(app.db(), { customerId: "cu_wulan", lines: [{ sku: "TAS-TOTE-CNV", qty: 1 }], redeemPoints: 375 }).net).toBe(37500);
  });
});

describe("vouchers and promos", () => {
  const cart = (lines: { sku: string; qty: number }[], o: Partial<Parameters<typeof priceCart>[1]> = {}) => priceCart(app.db(), { lines, today: today(), ...o });

  it("percent voucher with min spend and cap", () => {
    expect(() => cart([{ sku: "HIJ-VOAL-MOCCA", qty: 1 }], { voucherCode: "HEMAT10", customerId: "cu_dimas" })).toThrow(/minimal/);
    expect(cart([{ sku: "TAS-TOTE-CNV", qty: 2 }], { voucherCode: "hemat10", customerId: "cu_dimas" }).discounts).toEqual([expect.objectContaining({ kind: "voucher", amount: 15000, code: "HEMAT10" })]);
    expect(cart([{ sku: "SPT-SNK-PTH-42", qty: 2 }], { voucherCode: "HEMAT10", customerId: "cu_dimas" }).discountTotal).toBe(25000);
  });

  it("rejects unknown, expired, inactive, not-yet-valid and no-customer uses", async () => {
    expect(() => cart([{ sku: "TAS-TOTE-CNV", qty: 3 }], { voucherCode: "NOPE" })).toThrow(/tidak ditemukan/);
    expect(() => cart([{ sku: "SPT-SNK-PTH-42", qty: 1 }], { voucherCode: "LEBARAN", customerId: "cu_dimas" })).toThrow(/berakhir/);
    expect(() => cart([{ sku: "TAS-TOTE-CNV", qty: 3 }], { voucherCode: "HEMAT10" })).toThrow(/pelanggan terdaftar/);
    svc.toggleVoucher("vc_hemat10");
    expect(() => cart([{ sku: "TAS-TOTE-CNV", qty: 3 }], { voucherCode: "HEMAT10", customerId: "cu_dimas" })).toThrow(/nonaktif/);
    svc.toggleVoucher("vc_hemat10");
    app.dbm.writeDB((db) => (salesList(db, "vouchers").find((v) => v.code === "HEMAT10")!.startDate = addDays(today(), 3)));
    expect(() => cart([{ sku: "TAS-TOTE-CNV", qty: 3 }], { voucherCode: "HEMAT10", customerId: "cu_dimas" })).toThrow(/mulai/);
  });

  it("enforces per-customer and total usage limits; cancelled orders free the use", async () => {
    const id = await sale([{ sku: "TAS-TOTE-CNV", qty: 2 }], { sales: { customerId: "cu_dimas", voucherCode: "HEMAT10" } });
    expect(order(app.db(), id).subtotal).toBe(135000);
    await expect(sale([{ sku: "TAS-TOTE-CNV", qty: 2 }], { sales: { customerId: "cu_dimas", voucherCode: "HEMAT10" } })).rejects.toThrow(/sudah memakai/);
    app.dbm.writeDB((db) => (order(db, id).status = "cancelled"));
    expect(cart([{ sku: "TAS-TOTE-CNV", qty: 2 }], { voucherCode: "HEMAT10", customerId: "cu_dimas" }).discountTotal).toBe(15000);
    app.dbm.writeDB((db) => (salesList(db, "vouchers").find((v) => v.code === "HEMAT10")!.maxUses = 1));
    await sale([{ sku: "TAS-TOTE-CNV", qty: 2 }], { sales: { customerId: "cu_ratna", voucherCode: "HEMAT10" } });
    expect(() => cart([{ sku: "TAS-TOTE-CNV", qty: 2 }], { voucherCode: "HEMAT10", customerId: "cu_salsa" })).toThrow(/Kuota/);
  });

  it("scopes a voucher to categories", () => {
    expect(() => cart([{ sku: "SPT-SNK-PTH-42", qty: 1 }], { voucherCode: "MUSLIM15" })).toThrow(/tidak berlaku/);
    expect(cart([{ sku: "GMS-RAYON-SAGE", qty: 1 }, { sku: "TAS-TOTE-CNV", qty: 1 }], { voucherCode: "MUSLIM15" }).discountTotal).toBe(15000);
  });

  it("buy X get Y and threshold promos; one promo, the largest", () => {
    const p = salesList(app.db(), "promos").find((x) => x.id === "pr_kaoskaki")!;
    const line = (qty: number) => [{ sku: "KOS-ANKLE-3P", qty, price: 35000, category: "Aksesoris" }];
    expect(promoDiscount(p, line(2), today())).toBe(0);
    expect(promoDiscount(p, line(3), today())).toBe(35000);
    expect(promoDiscount(p, line(5), today())).toBe(35000);
    expect(promoDiscount(p, line(6), today())).toBe(70000);
    expect(cart([{ sku: "KOS-ANKLE-3P", qty: 3 }]).discounts).toEqual([expect.objectContaining({ kind: "promo", amount: 35000 })]);
    // 4 × 279.000 = 1.116.000 ≥ 1 juta → 5% = 55.800
    expect(cart([{ sku: "SPT-SNK-PTH-42", qty: 4 }]).discountTotal).toBe(55800);
    // Both apply: 30 socks (10 free = 350.000) beats 5% of 1.050.000.
    expect(cart([{ sku: "KOS-ANKLE-3P", qty: 30 }]).discounts).toHaveLength(1);
    expect(cart([{ sku: "KOS-ANKLE-3P", qty: 30 }]).discountTotal).toBe(350000);
  });

  it("stacking: a non-stackable voucher replaces the promo, a stackable one adds to it", () => {
    const a = cart([{ sku: "KOS-ANKLE-3P", qty: 3 }, { sku: "TAS-TOTE-CNV", qty: 1 }], { voucherCode: "HEMAT10", customerId: "cu_dimas" });
    expect(a.discounts.map((d) => d.kind)).toEqual(["voucher"]);
    expect(a.notes[0]).toMatch(/menggantikan/);
    const b = cart([{ sku: "KOS-ANKLE-3P", qty: 3 }, { sku: "GMS-RAYON-SAGE", qty: 1 }], { voucherCode: "MUSLIM15" });
    expect(b.discounts.map((d) => [d.kind, d.amount])).toEqual([["promo", 35000], ["voucher", 15000]]);
  });

  it("marketplace orders are never touched by the engine", () => {
    const mp = app.db().orders.filter((o) => o.storeId !== "manual");
    expect(mp.every((o) => !o.sales)).toBe(true);
  });
});

describe("PPN", () => {
  it("inclusive and exclusive math with rounding", () => {
    expect(computeTax(111000, { rate: 11, inclusive: true })).toEqual({ rate: 11, inclusive: true, dpp: 100000, ppn: 11000 });
    expect(computeTax(100000, { rate: 11, inclusive: false })).toEqual({ rate: 11, inclusive: false, dpp: 100000, ppn: 11000 });
    expect(computeTax(99999, { rate: 11, inclusive: true })).toMatchObject({ dpp: 90089, ppn: 9910 });
    expect(computeTax(99999, { rate: 11, inclusive: false })).toMatchObject({ dpp: 99999, ppn: 11000 });
    expect(computeTax(1, { rate: 11, inclusive: false }).ppn).toBe(0);
    expect(computeTax(112000, { rate: 12, inclusive: true })).toMatchObject({ dpp: 100000, ppn: 12000 });
    expect(computeTax(100000, { rate: 11.5, inclusive: false }).ppn).toBe(11500);
  });

  it("validates settings", () => {
    expect(() => validateTaxSettings({ pkp: true, npwp: "", rate: 11, inclusive: true })).toThrow(/NPWP/);
    expect(() => validateTaxSettings({ pkp: false, npwp: "", rate: 60, inclusive: true })).toThrow(/Tarif/);
    expect(() => validateTaxSettings({ pkp: false, npwp: "123", rate: 11, inclusive: true })).toThrow(/15 atau 16/);
    expect(validateTaxSettings({ pkp: true, npwp: "01.234.567.8-901.234", rate: 11, inclusive: false })).toMatchObject({ npwp: "012345678901234" });
  });

  it("PKP off by default; POS inclusive keeps the price, exclusive adds PPN; subtotal is the DPP", async () => {
    expect(taxOf(app.db()).pkp).toBe(false);
    setTax(true, true);
    const a = order(app.db(), await sale([{ sku: "TAS-TOTE-CNV", qty: 1 }]));
    expect(a).toMatchObject({ subtotal: 67568, total: 75000, sales: { tax: { dpp: 67568, ppn: 7432, inclusive: true } } });
    setTax(true, false);
    const b = order(app.db(), await sale([{ sku: "TAS-TOTE-CNV", qty: 1 }], { payment: "cash", cashReceived: 83250 }));
    expect(b).toMatchObject({ subtotal: 75000, total: 83250, pos: { change: 0 } });
    await expect(sale([{ sku: "TAS-TOTE-CNV", qty: 1 }], { payment: "cash", cashReceived: 75000 })).rejects.toThrow(/kurang/);
  });

  it("tax report totals: keluaran from sales, masukan from PO receipts with PPN; CSV", async () => {
    setTax(true, true);
    const a = await sale([{ sku: "TAS-TOTE-CNV", qty: 1 }]);
    const b = await sale([{ sku: "HIJ-VOAL-MOCCA", qty: 2 }]);
    const po = app.db().purchaseOrders!.find((p) => p.receipts.length)!;
    svc.setPoTax(po.id, 11, "010.000-26.00000001");
    const from = "2000-01-01", to = "2100-01-01";
    const r = taxReport(app.db(), from, to);
    const sum = [a, b].map((id) => order(app.db(), id).sales!.tax!).reduce((x, t) => ({ dpp: x.dpp + t.dpp, ppn: x.ppn + t.ppn }), { dpp: 0, ppn: 0 });
    expect(r.keluaran).toEqual(sum);
    expect(r.output).toHaveLength(2);
    const value = po.receipts.reduce((x, rc) => x + rc.lines.reduce((y, l) => y + l.qty * l.unitCost, 0), 0);
    expect(r.masukan.dpp + r.masukan.ppn).toBe(value);
    expect(r.input.every((x) => x.ref === "010.000-26.00000001")).toBe(true);
    expect(r.net).toBe(r.keluaran.ppn - r.masukan.ppn);
    const csv = taxCsv(r, from, to);
    expect(csv).toContain("bantuan rekap");
    expect(csv).toContain(`total_keluaran,,,,,,${sum.dpp},${sum.ppn}`);
    // Outside the period: nothing.
    expect(taxReport(app.db(), "2000-01-01", "2000-01-02").output).toHaveLength(0);
  });
});

describe("quote → order → invoice → payment", () => {
  const quote = (o: Partial<Parameters<typeof svc.createQuote>[0]> = {}, allowOverride = false) =>
    svc.createQuote({ customerId: "cu_ratna", lines: [{ sku: "HIJ-VOAL-MOCCA", qty: 12 }, { sku: "TAS-TOTE-CNV", qty: 2, price: 1 }], discount: 0, shippingFee: 20000, validUntil: "", warehouseId: "wh_jkt", note: "", ...o }, { allowOverride, by: "CS" });

  it("prices from the pricelist; only Owner/Admin may override or discount", () => {
    const id1 = quote();
    const q = salesList(app.db(), "quotes").find((x) => x.id === id1)!;
    expect(q.lines.map((l) => [l.sku, l.price])).toEqual([["HIJ-VOAL-MOCCA", 34000], ["TAS-TOTE-CNV", 67500]]);
    expect(q.validUntil).toBe(addDays(today(), 14));
    expect(q.number).toMatch(/^QT-\d{4}-\d{4}$/);
    expect(() => quote({ discount: 5000 })).toThrow(/Owner\/Admin/);
    const id2 = quote({ discount: 5000 }, true);
    const q2 = salesList(app.db(), "quotes").find((x) => x.id === id2)!;
    expect(q2.lines[1]!.price).toBe(1);
    expect(() => quote({ validUntil: "2000-01-01" })).toThrow(/lewat/);
    expect(() => quote({ customerId: "" })).toThrow(/pelanggan/);
  });

  it("converts once, reserves stock, counts revenue once; partial invoices add up to the order total", async () => {
    const before = rowOf(app.db(), "HIJ-VOAL-MOCCA", "wh_jkt");
    const qid = quote();
    const pnl0 = buildPnl(app.db(), new Date(Date.now() - 86400000), new Date(Date.now() + 86400000)).total.revenue;
    const { orderId } = await svc.convertQuote(qid);
    await expect(svc.convertQuote(qid)).rejects.toThrow(/sudah jadi pesanan/);
    const db = app.db();
    const o = order(db, orderId);
    expect(o).toMatchObject({ status: "to_process", paymentStatus: "unpaid", stockReserved: true, subtotal: 12 * 34000 + 2 * 67500, total: 12 * 34000 + 2 * 67500 + 20000 });
    expect(rowOf(db, "HIJ-VOAL-MOCCA", "wh_jkt").reserved).toBe(before.reserved + 12);
    expectInvariants(db, app.erp.pushQty, "after quote convert");
    const pnl1 = buildPnl(db, new Date(Date.now() - 86400000), new Date(Date.now() + 86400000)).total.revenue;
    expect(pnl1 - pnl0).toBe(o.subtotal);
    expect(uninvoiced(db).find((x) => x.order.id === orderId)?.amount).toBe(o.total);

    expect(() => draftInvoice(db, o, [{ line: 0, qty: 13 }], { includeShipping: false, issueDate: today() })).toThrow(/sisa/);
    expect(() => draftInvoice(db, o, [], { includeShipping: false, issueDate: today() })).toThrow(/minimal satu/);
    const i1 = svc.createInvoice(orderId, [{ line: 0, qty: 5 }], { includeShipping: false, by: "A" });
    expect(i1).toMatchObject({ gross: 170000, shippingFee: 0, total: 170000, dueDate: addDays(today(), 14) });
    const i2 = svc.createInvoice(orderId, [{ line: 0, qty: 7 }, { line: 1, qty: 2 }], { includeShipping: false, by: "A" });
    expect(i2.shippingFee).toBe(20000);
    expect(i1.total + i2.total).toBe(o.total);
    expect(() => svc.createInvoice(orderId, [{ line: 0, qty: 1 }], { includeShipping: false, by: "A" })).toThrow(/sisa/);
    expect(uninvoiced(app.db()).some((x) => x.order.id === orderId)).toBe(false);

    // DP, installment, overpayment, pelunasan.
    expect(() => svc.recordInvoicePayment(i1.id, { amount: 170001, date: today(), method: "transfer", kind: "full", reference: "", note: "" }, "A")).toThrow(/melebihi/);
    expect(svc.recordInvoicePayment(i1.id, { amount: 50000, date: today(), method: "transfer", kind: "dp", reference: "", note: "" }, "A")).toBe(120000);
    expect(invoiceStatus(salesList(app.db(), "invoices").find((x) => x.id === i1.id)!, today())).toBe("partial");
    svc.recordInvoicePayment(i1.id, { amount: 120000, date: today(), method: "cash", kind: "full", reference: "", note: "" }, "A");
    expect(order(app.db(), orderId).paymentStatus).toBe("unpaid");
    expect(() => svc.voidInvoice(i1.id)).toThrow(/pembayaran/);
    svc.recordInvoicePayment(i2.id, { amount: i2.total, date: today(), method: "qris", kind: "full", reference: "", note: "" }, "A");
    expect(order(app.db(), orderId).paymentStatus).toBe("paid");
    expect(() => svc.recordInvoicePayment(i2.id, { amount: 1, date: today(), method: "qris", kind: "full", reference: "", note: "" }, "A")).toThrow(/lunas/);
    // Payments never change revenue.
    expect(buildPnl(app.db(), new Date(Date.now() - 86400000), new Date(Date.now() + 86400000)).total.revenue).toBe(pnl1);
  });

  it("spreads discount and PPN over partial invoices with the remainder on the last one", async () => {
    setTax(true, false);
    const qid = quote({ discount: 10001, lines: [{ sku: "HIJ-VOAL-MOCCA", qty: 3 }, { sku: "TAS-TOTE-CNV", qty: 1 }] }, true);
    const { orderId } = await svc.convertQuote(qid);
    const o = order(app.db(), orderId);
    const gross = 3 * 38000 + 67500;
    expect(o.sales?.tax).toMatchObject({ dpp: gross - 10001, ppn: Math.round((gross - 10001) * 0.11) });
    const a = svc.createInvoice(orderId, [{ line: 0, qty: 1 }], { includeShipping: true, by: "A" });
    const b = svc.createInvoice(orderId, [{ line: 0, qty: 2 }], { includeShipping: false, by: "A" });
    const c = svc.createInvoice(orderId, [{ line: 1, qty: 1 }], { includeShipping: false, by: "A" });
    expect(a.shippingFee).toBe(20000);
    expect(a.discount + b.discount + c.discount).toBe(10001);
    expect(a.ppn + b.ppn + c.ppn).toBe(o.sales!.tax!.ppn);
    expect(a.total + b.total + c.total).toBe(o.total);
    svc.voidInvoice(c.id);
    expect(outstandingOf(salesList(app.db(), "invoices").find((x) => x.id === c.id)!)).toBe(0);
    const c2 = svc.createInvoice(orderId, [{ line: 1, qty: 1 }], { includeShipping: false, by: "A" });
    expect(c2.total).toBe(c.total);
  });

  it("expired and cancelled quotes cannot convert; short stock blocks conversion", async () => {
    const qid = quote();
    app.dbm.writeDB((db) => (salesList(db, "quotes").find((q) => q.id === qid)!.validUntil = addDays(today(), -1)));
    await expect(svc.convertQuote(qid)).rejects.toThrow(/kedaluwarsa/);
    const q2 = quote();
    svc.cancelQuote(q2);
    await expect(svc.convertQuote(q2)).rejects.toThrow(/dibatalkan/);
    const q3 = quote({ lines: [{ sku: "JAM-ANLG-SLV", qty: 999 }] });
    const before = JSON.stringify(app.db().orders);
    await expect(svc.convertQuote(q3)).rejects.toThrow(/Stok/);
    expect(JSON.stringify(app.db().orders)).toBe(before);
  });

  it("marketplace orders cannot be invoiced here", () => {
    const mp = app.db().orders.find((o) => o.storeId !== "manual" && o.status === "completed")!;
    expect(() => svc.createInvoice(mp.id, [{ line: 0, qty: 1 }], { includeShipping: false, by: "A" })).toThrow(/marketplace/);
  });
});

describe("receivables aging", () => {
  it("buckets by days past due and sums the seed", () => {
    expect([0, 1, 30, 31, 60, 61, 90, 91].map(bucketOf)).toEqual(["current", "d1_30", "d1_30", "d31_60", "d31_60", "d61_90", "d61_90", "d90"]);
    const rows = receivableRows(app.db(), today());
    const salsa = rows.find((r) => r.customerId === "cu_salsa")!;
    expect(salsa).toMatchObject({ daysOverdue: 19, bucket: "d1_30", paid: 0 });
    const ratna = rows.find((r) => r.customerId === "cu_ratna")!;
    expect(ratna.bucket).toBe("current");
    expect(ratna.paid).toBeGreaterThan(0);
    const s = agingSummary(rows);
    expect(s.total).toBe(salsa.outstanding + ratna.outstanding);
    expect(s).toMatchObject({ overdueCount: 1, overdueAmount: salsa.outstanding });
    expect(s.by.d1_30.amount).toBe(salsa.outstanding);
    expect(receivableRows(app.db(), addDays(today(), 100)).every((r) => r.bucket === "d90" || r.bucket === "d61_90")).toBe(true);
  });
});

describe("repairs", () => {
  const ticket = (o: Partial<Parameters<typeof rep.createRepair>[0]> = {}) =>
    rep.createRepair({ customerId: "cu_dimas", customerName: "", customerPhone: "", orderId: "", productSku: "JAM-ANLG-SLV", productName: "", serial: "S1", complaint: "Mati", warranty: false, receivedDate: today(), warehouseId: "wh_jkt", serviceFee: 50000, ...o }, "CS");

  it("validates and enforces the status flow", async () => {
    expect(() => ticket({ complaint: "" })).toThrow(/keluhan/);
    expect(() => ticket({ customerId: "", customerName: "" })).toThrow(/nama pelanggan/);
    expect(() => ticket({ orderId: "od_nope" })).toThrow(/Pesanan asal/);
    const id = ticket();
    await expect(rep.setRepairStatus(id, "returned", "", "CS")).rejects.toThrow(/tidak bisa/);
    await rep.setRepairStatus(id, "diagnosis", "", "CS");
    await rep.setRepairStatus(id, "rejected", "Tidak bisa diperbaiki", "CS");
    expect(app.db().orders.some((o) => o.sales?.repairId === id)).toBe(false);
    await rep.setRepairStatus(id, "returned", "", "CS");
    expect(salesList(app.db(), "repairs").find((t) => t.id === id)!.history.map((h) => h.status)).toEqual(["received", "diagnosis", "rejected", "returned"]);
  });

  it("finishing deducts parts from stock and invoices parts + fee", async () => {
    const id = ticket();
    expect(() => rep.addRepairPart(id, "SPR-BAT-SR626", 999)).toThrow(/Stok/);
    rep.addRepairPart(id, "SPR-BAT-SR626", 1);
    rep.addRepairPart(id, "SPR-BAT-SR626", 1);
    const before = rowOf(app.db(), "SPR-BAT-SR626", "wh_jkt");
    await rep.setRepairStatus(id, "diagnosis", "", "CS");
    await rep.setRepairStatus(id, "repaired", "", "CS");
    const db = app.db();
    const t = salesList(db, "repairs").find((x) => x.id === id)!;
    expect(rowOf(db, "SPR-BAT-SR626", "wh_jkt").onHand).toBe(before.onHand - 2);
    expect(db.movements.at(-1)).toMatchObject({ sku: "SPR-BAT-SR626", delta: -2 });
    const o = order(db, t.serviceOrderId!);
    expect(o).toMatchObject({ status: "completed", subtotal: 90000, total: 90000, paymentStatus: "unpaid" });
    const inv = salesList(db, "invoices").find((i) => i.id === t.invoiceId)!;
    expect(inv.total).toBe(90000);
    expect(inv.lines.map((l) => l.name)).toContain(`Jasa servis ${t.number}`);
    expect(() => rep.addRepairPart(id, "SPR-BAT-SR626", 1)).toThrow(/selesai/);
    expectInvariants(db, app.erp.pushQty, "after repair");
  });

  it("warranty repairs: parts free, cost still in HPP, no invoice when nothing is charged", async () => {
    const id = ticket({ warranty: true, serviceFee: 0 });
    rep.addRepairPart(id, "SPR-BAT-SR626", 1);
    await rep.setRepairStatus(id, "diagnosis", "", "CS");
    await rep.setRepairStatus(id, "repaired", "", "CS");
    const t = salesList(app.db(), "repairs").find((x) => x.id === id)!;
    const o = order(app.db(), t.serviceOrderId!);
    expect(o).toMatchObject({ total: 0, paymentStatus: "paid" });
    expect(t.invoiceId).toBeUndefined();
    const range = [new Date(Date.now() - 3600000), new Date(Date.now() + 3600000)] as const;
    const p = buildPnl(app.db(), ...range).perUnit.find((u) => u.id === "manual")!;
    expect(p.cogs).toBeGreaterThanOrEqual(6000);
  });
});

describe("P&L consistency", () => {
  it("revenue = net of discounts and excludes PPN; marketplace orders unchanged", async () => {
    setTax(true, true);
    const range = [new Date(Date.now() - 3600000), new Date(Date.now() + 3600000)] as const;
    const r0 = buildPnl(app.db(), ...range).total.revenue;
    const id = await sale([{ sku: "KOS-ANKLE-3P", qty: 3 }], { discount: 5000 });
    const o = order(app.db(), id);
    // 105.000 - 35.000 promo - 5.000 cashier = 65.000 incl. PPN → DPP 58.559
    expect(o.sales?.discounts.map((d) => d.amount)).toEqual([35000, 5000]);
    expect(o.pos).toMatchObject({ gross: 105000, discount: 40000 });
    expect(o.total).toBe(65000);
    expect(o.subtotal).toBe(58559);
    expect(buildPnl(app.db(), ...range).total.revenue - r0).toBe(58559);
  });
});

describe("tenant isolation", () => {
  it("sales data is per tenant; the demo tenant seeds PKP on, tenant #1 off", async () => {
    const { withTenant } = await import("@/lib/tenant");
    expect(withTenant("demo", () => taxOf(app.dbm.readDB()).pkp)).toBe(true);
    expect(taxOf(app.db()).pkp).toBe(false);
    withTenant("demo", () => svc.saveCustomer({ name: "Hanya di demo", phone: "0811-2222-3333", email: "", tags: "", note: "", groupId: "", termsDays: "", npwp: "" }));
    expect(salesList(app.db(), "customers").some((c) => c.name === "Hanya di demo")).toBe(false);
    expect(withTenant("demo", () => salesList(app.dbm.readDB(), "customers").some((c) => c.name === "Hanya di demo"))).toBe(true);
  });
});

describe("expired lots are not free stock", () => {
  it("POS, manual orders, quote conversion and repair parts skip units in expired lots", async () => {
    const { freeStock } = await import("@/lib/pos/sale");
    const sku = "TAS-TOTE-CNV";
    const row = rowOf(app.db(), sku, "wh_jkt");
    const free = row.onHand - row.reserved;
    // Track lots on the SKU: everything sellable sits in one expired lot except 1 unit.
    app.dbm.writeDB((db) => {
      db.products.find((p) => p.sku === sku)!.trackLots = true;
      (db.lots ??= []).push({ sku, warehouseId: "wh_jkt", lotNo: "OLD-1", expiry: "2000-01-01", qty: row.onHand - 1, receivedAt: "1999-01-01T00:00:00Z" });
      db.lots.push({ sku, warehouseId: "wh_jkt", lotNo: "NEW-1", expiry: null, qty: 1, receivedAt: "2026-01-01T00:00:00Z" });
    });
    expect(freeStock(app.db(), sku, "wh_jkt")).toBe(free - (row.onHand - 1));
    await expect(sale([{ sku, qty: 2 }])).rejects.toThrow(/tidak cukup/);
    await expect(orders.createManualOrder({ buyerName: "X", buyerPhone: "", buyerAddress: "", buyerCity: "", salesChannel: "whatsapp", warehouseId: "wh_jkt", courier: "", shippingFee: 0, paymentStatus: "paid", items: [{ sku, qty: 2, price: 75000 }] })).rejects.toThrow(/kedaluwarsa tidak dihitung/);
    const q = svc.createQuote({ customerId: "cu_ratna", lines: [{ sku, qty: 2 }], discount: 0, shippingFee: 0, validUntil: "", warehouseId: "wh_jkt", note: "" }, { allowOverride: false, by: "A" });
    await expect(svc.convertQuote(q)).rejects.toThrow(/Stok/);
    const t = rep.createRepair({ customerId: "", customerName: "Andi", customerPhone: "", orderId: "", productSku: "", productName: "Tas", serial: "", complaint: "Robek", warranty: false, receivedDate: today(), warehouseId: "wh_jkt", serviceFee: 0 }, "CS");
    expect(() => rep.addRepairPart(t, sku, 2)).toThrow(/Stok/);
  });
});
