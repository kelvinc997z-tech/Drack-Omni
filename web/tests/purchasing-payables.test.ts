import { beforeEach, describe, expect, it } from "vitest";
import { addDays, payablesCsv, payablesSummary, poPayable, supplierCashOut, validatePayment } from "@/lib/inventory/payables";
import { mailtoLink, poMessage, poSubject, waLink } from "@/lib/inventory/po-send";
import { cheaperAlternative, lastPriceOf, priceComparison, suggestedCost, supplierStats } from "@/lib/inventory/supplier-prices";
import { formatNpwp, normalizeNpwp, normalizePhone, waNumberOf } from "@/lib/inventory/supplier-profile";
import type { DB, PurchaseOrder, Supplier } from "@/lib/types";
import { freshApp, type App } from "./helpers";

const DAY = 86400000;
const NOW = new Date("2026-11-22T05:00:00Z"); // 12:00 WIB

function sup(id: string, extra: Partial<Supplier> = {}): Supplier {
  return { id, name: id.toUpperCase(), contact: "", phone: "", email: "", leadTimeDays: 5, skus: [], note: "", createdAt: "2026-01-01T00:00:00Z", ...extra };
}

function po(id: string, extra: Partial<PurchaseOrder> = {}): PurchaseOrder {
  return { id, number: `PO-${id}`, supplierId: "s1", warehouseId: "wh", status: "ordered", createdAt: "2026-11-01T00:00:00Z", orderedAt: "2026-11-01T03:00:00Z", expectedAt: "2026-11-06T03:00:00Z", closedAt: null, note: "", lines: [{ sku: "A", qty: 10, unitCost: 1000, receivedQty: 0 }], receipts: [], ...extra };
}

const rcv = (at: string, qty: number, unitCost = 1000, sku = "A") => ({ id: `r${at}`, at, warehouseId: "wh", note: "", lines: [{ sku, qty, unitCost }] });

function mini(pos: PurchaseOrder[], suppliers: Supplier[] = [sup("s1", { paymentTermsDays: 30 })], extra: Partial<DB> = {}): DB {
  return { version: 1, stores: [], products: [{ sku: "A", name: "Barang A", category: "", cost: 900, price: 2000, weightGram: 1, emoji: "", createdAt: "" }], warehouses: [], stock: [], listings: [], orders: [], movements: [], syncLogs: [], settings: { stockPushPercent: 100, lowStockThreshold: 5, defaultWarehouseId: "wh" }, suppliers, purchaseOrders: pos, ...extra };
}

const pay = (amount: number, date = "2026-11-10", kind?: "refund") => ({ id: `p${amount}${date}`, date, amount, method: "transfer" as const, reference: "", note: "", createdAt: `${date}T00:00:00Z`, createdBy: "t", ...(kind ? { kind } : {}) });

describe("supplier prices", () => {
  let app: App;
  let purchasing: typeof import("@/lib/inventory/purchasing");
  beforeEach(async () => {
    app = await freshApp();
    purchasing = await import("@/lib/inventory/purchasing");
  });

  it("auto-fills a PO line from the price list, then the supplier's last price, then HPP", () => {
    const s = purchasing.saveSupplier({ name: "Tes Harga", contact: "", phone: "", email: "", leadTimeDays: 3, note: "" });
    const hpp = app.db().products.find((p) => p.sku === "DMP-KULIT-CKL")!.cost;
    expect(suggestedCost(app.db(), s.id, "DMP-KULIT-CKL")).toEqual({ unitCost: hpp, source: "hpp" });

    const order = purchasing.createPurchaseOrder({ supplierId: s.id, warehouseId: "wh_jkt", lines: [{ sku: "DMP-KULIT-CKL", qty: 5, unitCost: 50500 }] });
    purchasing.placePurchaseOrder(order.id);
    expect(suggestedCost(app.db(), s.id, "DMP-KULIT-CKL").source).toBe("hpp"); // ordered, not received: no last price yet
    return purchasing.receivePurchaseOrder(order.id, { warehouseId: "wh_jkt", lines: [{ sku: "DMP-KULIT-CKL", qty: 5 }] }).then(() => {
      expect(suggestedCost(app.db(), s.id, "DMP-KULIT-CKL")).toEqual({ unitCost: 50500, source: "last" });
      purchasing.setSupplierPrice(s.id, "DMP-KULIT-CKL", 49000, 10);
      expect(suggestedCost(app.db(), s.id, "DMP-KULIT-CKL")).toEqual({ unitCost: 49000, source: "pricelist" });

      // addPoLine without a cost uses the same priority; another supplier's prices never leak in.
      const draft = purchasing.createPurchaseOrder({ supplierId: s.id, warehouseId: "wh_jkt", lines: [] });
      purchasing.addPoLine(draft.id, { sku: "DMP-KULIT-CKL", qty: 10 });
      purchasing.addPoLine(draft.id, { sku: "KOS-ANKLE-3P", qty: 3 });
      const lines = app.db().purchaseOrders!.find((p) => p.id === draft.id)!.lines;
      expect(lines.find((l) => l.sku === "DMP-KULIT-CKL")!.unitCost).toBe(49000);
      expect(lines.find((l) => l.sku === "KOS-ANKLE-3P")!.unitCost).toBe(app.db().products.find((p) => p.sku === "KOS-ANKLE-3P")!.cost);
      // An explicit cost wins, and savePrice writes it to the price list.
      purchasing.addPoLine(draft.id, { sku: "KOS-ANKLE-3P", qty: 1, unitCost: 11000, savePrice: true });
      expect(app.db().suppliers!.find((x) => x.id === s.id)!.prices!.find((p) => p.sku === "KOS-ANKLE-3P")!.unitCost).toBe(11000);
    });
  });

  it("updates the supplier's last price per SKU on every receipt", async () => {
    const order = purchasing.createPurchaseOrder({ supplierId: "sup_aksesori", warehouseId: "wh_jkt", lines: [{ sku: "JAM-ANLG-SLV", qty: 4, unitCost: 105000 }] });
    purchasing.placePurchaseOrder(order.id);
    await purchasing.receivePurchaseOrder(order.id, { warehouseId: "wh_jkt", lines: [{ sku: "JAM-ANLG-SLV", qty: 2 }] });
    const last = app.db().suppliers!.find((s) => s.id === "sup_aksesori")!.lastPrices!.find((l) => l.sku === "JAM-ANLG-SLV")!;
    expect(last).toMatchObject({ unitCost: 105000, poId: order.id });
    expect(lastPriceOf(app.db(), "sup_aksesori", "JAM-ANLG-SLV")!.unitCost).toBe(105000);
    // Other suppliers are untouched.
    expect(app.db().suppliers!.find((s) => s.id === "sup_tekstil")!.lastPrices?.some((l) => l.sku === "JAM-ANLG-SLV") ?? false).toBe(false);
  });

  it("falls back to receipts for suppliers saved before last prices existed", () => {
    const db = mini([po("a", { status: "received", receipts: [rcv("2026-11-03T00:00:00Z", 4, 950), rcv("2026-11-05T00:00:00Z", 6, 980)] })]);
    expect(lastPriceOf(db, "s1", "A")).toEqual({ unitCost: 980, at: "2026-11-05T00:00:00Z" });
    expect(suggestedCost(db, "s1", "A").source).toBe("last");
  });

  it("compares suppliers' prices for a SKU and flags the cheapest", () => {
    const db = app.db();
    const offers = priceComparison(db, "KAO-BSC-HTM-L");
    expect(offers.map((o) => [o.supplierId, o.unitCost])).toEqual([["sup_muslim", 26500], ["sup_tekstil", 28000]]);
    expect(offers[0]).toMatchObject({ cheapest: true, preferred: false, minQty: 48 });
    expect(offers[1]).toMatchObject({ cheapest: false, preferred: true });
    expect(cheaperAlternative(db, "KAO-BSC-HTM-L", "sup_tekstil", 28000)?.supplierId).toBe("sup_muslim");
    expect(cheaperAlternative(db, "KAO-BSC-HTM-L", "sup_muslim", 26500)).toBeNull();
    // Ties are all cheapest.
    const tie = mini([], [sup("s1", { prices: [{ sku: "A", unitCost: 500, updatedAt: "" }] }), sup("s2", { prices: [{ sku: "A", unitCost: 500, updatedAt: "" }] })]);
    expect(priceComparison(tie, "A").every((o) => o.cheapest)).toBe(true);
  });

  it("restock picks the preferred supplier's price and shows a cheaper alternative", async () => {
    const restock = await import("@/lib/inventory/restock");
    const row = restock.restockPlan(app.db()).find((r) => r.sku === "KAO-BSC-HTM-L")!;
    expect(row.supplierId).toBe("sup_tekstil");
    expect(row).toMatchObject({ unitCost: 28000, priceSource: "pricelist" });
    expect(row.cheapest).toMatchObject({ supplierId: "sup_muslim", unitCost: 26500 });
    const gms = restock.restockPlan(app.db()).find((r) => r.sku === "GMS-RAYON-SAGE")!;
    expect(gms.cheapest).toBeNull();
  });
});

describe("supplier stats", () => {
  it("sums received spend (year and all time), counts POs, on-time rate and observed lead time", () => {
    const db = mini([
      // On time: last receipt the same Jakarta day as expected (late UTC evening = next day WIB counts by WIB).
      po("a", { status: "received", orderedAt: "2026-11-01T03:00:00Z", expectedAt: "2026-11-05T03:00:00Z", receipts: [rcv("2026-11-04T03:00:00Z", 4), rcv("2026-11-05T10:00:00Z", 6)], lines: [{ sku: "A", qty: 10, unitCost: 1000, receivedQty: 10 }] }),
      // Late by a day.
      po("b", { status: "received", orderedAt: "2026-10-01T03:00:00Z", expectedAt: "2026-10-05T03:00:00Z", receipts: [rcv("2026-10-07T03:00:00Z", 10, 2000)], lines: [{ sku: "A", qty: 10, unitCost: 2000, receivedQty: 10 }] }),
      // Last year.
      po("c", { status: "received", orderedAt: "2025-12-01T03:00:00Z", expectedAt: "2025-12-10T03:00:00Z", receipts: [rcv("2025-12-09T03:00:00Z", 5, 1000)], lines: [{ sku: "A", qty: 5, unitCost: 1000, receivedQty: 5 }] }),
      po("d", { status: "partial", orderedAt: "2026-11-15T03:00:00Z", expectedAt: "2026-11-30T03:00:00Z", receipts: [rcv("2026-11-17T03:00:00Z", 1, 1000)], lines: [{ sku: "A", qty: 2, unitCost: 1000, receivedQty: 1 }] }),
      po("e", { status: "draft", orderedAt: null }),
      po("f", { supplierId: "other", status: "received", receipts: [rcv("2026-11-02T00:00:00Z", 100)] }),
    ]);
    const s = supplierStats(db, "s1", NOW);
    expect(s.poCount).toBe(4);
    expect(s.openCount).toBe(1);
    expect(s.spendAll).toBe(10000 + 20000 + 5000 + 1000);
    expect(s.spendYear).toBe(10000 + 20000 + 1000);
    expect(s.onTimeBase).toBe(3);
    expect(s.onTimeRate).toBeCloseTo(2 / 3);
    // First receipt − order: 3, 6, 8, 2 days.
    expect(s.avgLeadDays).toBe(4.8);
    expect(supplierStats(db, "nobody", NOW)).toMatchObject({ poCount: 0, onTimeRate: null, avgLeadDays: null, spendAll: 0 });
  });
});

describe("payables and payments", () => {
  const received = (extra: Partial<PurchaseOrder> = {}) =>
    po("r", { status: "received", lines: [{ sku: "A", qty: 10, unitCost: 1000, receivedQty: 10 }], receipts: [rcv("2026-11-03T03:00:00Z", 10)], ...extra });

  it("received basis: nothing owed before goods arrive, a DP is allowed up to the PO total", () => {
    const p = po("o");
    const db = mini([p]);
    expect(poPayable(db, p, NOW)).toMatchObject({ payable: 0, outstanding: 0, cap: 10000, status: "unpaid", dueDate: null, overdue: false });
    const dp = validatePayment(db, p, { date: "2026-11-02", amount: 4000, method: "transfer", reference: "DP", note: "" }, false, NOW);
    p.payments = [{ ...pay(0), ...dp, id: "dp" }];
    expect(poPayable(db, p, NOW)).toMatchObject({ paid: 4000, outstanding: 0, status: "partial" });
    // Over the PO total needs the explicit confirmation.
    expect(() => validatePayment(db, p, { date: "2026-11-02", amount: 6001, method: "cash", reference: "", note: "" }, false, NOW)).toThrow(/melebihi total PO/);
    expect(validatePayment(db, p, { date: "2026-11-02", amount: 6001, method: "cash", reference: "", note: "" }, true, NOW).amount).toBe(6001);
    expect(validatePayment(db, p, { date: "2026-11-02", amount: 6000, method: "cash", reference: "", note: "" }, false, NOW).amount).toBe(6000);
  });

  it("partial receipt owes the received value; installments then full payment make it Lunas", () => {
    const p = po("p", { status: "partial", lines: [{ sku: "A", qty: 10, unitCost: 1000, receivedQty: 6 }], receipts: [rcv("2026-11-04T03:00:00Z", 6)], payments: [pay(2000, "2026-11-01")] });
    const db = mini([p]);
    expect(poPayable(db, p, NOW)).toMatchObject({ payable: 6000, paid: 2000, outstanding: 4000, status: "partial", dueDate: "2026-12-04" });
    p.payments!.push(pay(4000, "2026-11-20"));
    expect(poPayable(db, p, NOW)).toMatchObject({ outstanding: 0, status: "partial" }); // paid all that arrived, 4 units still to come
    p.status = "received";
    p.lines[0].receivedQty = 10;
    p.receipts.push(rcv("2026-11-10T03:00:00Z", 4));
    p.payments!.push(pay(4000, "2026-11-21"));
    expect(poPayable(db, p, NOW)).toMatchObject({ payable: 10000, paid: 10000, outstanding: 0, status: "paid" });
  });

  it("ordered basis owes the full ordered value from the order date", () => {
    const p = po("o", { termsDays: 14 });
    const db = mini([p], undefined, { settings: { stockPushPercent: 100, lowStockThreshold: 5, defaultWarehouseId: "wh", payableBasis: "ordered" } });
    expect(poPayable(db, p, NOW)).toMatchObject({ basis: "ordered", payable: 10000, outstanding: 10000, dueDate: "2026-11-15", overdue: true, daysLate: 7 });
  });

  it("due date = first receipt (Jakarta day) + terms; overdue only after that day", () => {
    const db = mini([received({ termsDays: 14 })]);
    const r = poPayable(db, db.purchaseOrders![0], NOW);
    expect(r).toMatchObject({ dueDate: "2026-11-17", overdue: true, daysLate: 5, termsDays: 14 });
    // Terms frozen on the PO win over the supplier's current terms (30); without them the supplier's apply.
    const loose = mini([received()]);
    expect(poPayable(loose, loose.purchaseOrders![0], NOW)).toMatchObject({ termsDays: 30, dueDate: "2026-12-03", overdue: false, daysLate: -11 });
    // Due today is not overdue yet; cash terms on a receipt late in the WIB evening use the WIB date.
    const today = mini([received({ termsDays: 0, receipts: [rcv("2026-11-21T18:00:00Z", 10)] })]);
    expect(poPayable(today, today.purchaseOrders![0], NOW)).toMatchObject({ dueDate: "2026-11-22", overdue: false, daysLate: 0 });
    expect(addDays("2026-12-25", 10)).toBe("2027-01-04");
  });

  it("a cancelled PO with payments shows a refund due; refunds settle it and cannot exceed it", () => {
    const p = po("c", { status: "cancelled", payments: [pay(3000)] });
    const db = mini([p]);
    expect(poPayable(db, p, NOW)).toMatchObject({ payable: 0, cap: 0, refundDue: 3000, status: "refund", outstanding: 0 });
    expect(() => validatePayment(db, p, { date: "2026-11-20", amount: 100, method: "transfer", reference: "", note: "" }, true, NOW)).toThrow(/dibatalkan/);
    expect(() => validatePayment(db, p, { date: "2026-11-20", amount: 3001, method: "transfer", reference: "", note: "", kind: "refund" }, false, NOW)).toThrow(/melebihi/);
    p.payments!.push({ ...pay(3000, "2026-11-20", "refund") });
    expect(poPayable(db, p, NOW)).toMatchObject({ refundDue: 0, paid: 0, status: "unpaid" });
    expect(payablesSummary(db, NOW).refundDue).toBe(0);
  });

  it("a PO closed short with a bigger DP owes money back", () => {
    const p = po("s", { status: "received", lines: [{ sku: "A", qty: 10, unitCost: 1000, receivedQty: 4 }], receipts: [rcv("2026-11-04T03:00:00Z", 4)], payments: [pay(5000)] });
    expect(poPayable(mini([p]), p, NOW)).toMatchObject({ cap: 4000, refundDue: 1000, status: "refund", outstanding: 0 });
  });

  it("rejects invalid payments: draft PO, zero, future date, unknown method", () => {
    const d = po("d", { status: "draft" });
    const db = mini([d, po("o")]);
    const base = { date: "2026-11-20", amount: 100, method: "transfer", reference: "", note: "" };
    expect(() => validatePayment(db, d, base, false, NOW)).toThrow(/Pesan PO/);
    const o = db.purchaseOrders![1];
    expect(() => validatePayment(db, o, { ...base, amount: 0 }, false, NOW)).toThrow(/lebih dari 0/);
    expect(() => validatePayment(db, o, { ...base, date: "2026-11-23" }, false, NOW)).toThrow(/masa depan/);
    expect(() => validatePayment(db, o, { ...base, method: "crypto" }, false, NOW)).toThrow(/Metode/);
    expect(() => validatePayment(db, o, { ...base, date: "22/11/2026" }, false, NOW)).toThrow(/Tanggal/);
  });

  it("summarizes outstanding, overdue, due in 7 days and per-supplier balances", () => {
    const db = mini(
      [
        received({ id: "late", number: "PO-late", termsDays: 7 }), // due 11-10, overdue
        received({ id: "soon", number: "PO-soon", termsDays: 20, payments: [pay(2500)] }), // due 11-23, 7500 left
        received({ id: "later", number: "PO-later", supplierId: "s2", termsDays: 60 }), // due 2027-01-02
        po("dp", { supplierId: "s2", payments: [pay(1500)] }), // DP, nothing owed yet
        received({ id: "paid", number: "PO-paid", payments: [pay(10000)] }),
      ],
      [sup("s1", { paymentTermsDays: 30 }), sup("s2")],
    );
    const s = payablesSummary(db, NOW);
    expect(s.owing.map((r) => r.po.number)).toEqual(["PO-late", "PO-soon", "PO-later"]);
    expect(s.outstanding).toBe(10000 + 7500 + 10000);
    expect(s.overdue).toBe(10000);
    expect(s.overdueCount).toBe(1);
    expect(s.dueSoon).toBe(7500);
    expect(s.bySupplier.map((b) => [b.supplierId, b.outstanding, b.overdue, b.prepaid])).toEqual([["s1", 17500, 10000, 0], ["s2", 10000, 0, 1500]]);
    expect(supplierCashOut(db, "2026-11-01", "2026-11-30")).toMatchObject({ paid: 14000, refunded: 0, net: 14000, count: 3 });
    expect(supplierCashOut(db, "2026-12-01", "2026-12-31").count).toBe(0);
  });

  it("exports payables as CSV with a BOM, a header and neutralized formulas", () => {
    const db = mini([received({ number: "=HYPERLINK(1)", termsDays: 7, payments: [pay(1000)] })], [sup("s1", { name: "+CV Jahat" })]);
    const csv = payablesCsv(payablesSummary(db, NOW).rows);
    expect(csv.startsWith("﻿no_po,pemasok,")).toBe(true);
    const [, row] = csv.slice(1).split("\n");
    expect(row.split(",").slice(0, 2)).toEqual(["'=HYPERLINK(1)", "'+CV Jahat"]);
    expect(row).toContain(",10000,10000,1000,9000,Sebagian,7,2026-11-10,12,0");
  });

  it("the demo seed shows a paid PO, a partial DP and an overdue payable", async () => {
    const app = await freshApp();
    const s = payablesSummary(app.db());
    const by = (id: string) => s.rows.find((r) => r.po.id === id)!;
    expect(by("po_seed_1").status).toBe("paid");
    expect(by("po_seed_2")).toMatchObject({ status: "partial", paid: 1_000_000 });
    expect(by("po_seed_5")).toMatchObject({ status: "unpaid", overdue: true });
    expect(s.overdueCount).toBe(1);
    expect(app.db().suppliers!.filter((x) => x.prices?.length).length).toBeGreaterThanOrEqual(3);
  });
});

describe("supplier profile validation", () => {
  it("accepts Indonesian phone formats and normalizes to 62…", () => {
    expect(normalizePhone("0812-2201-4410")).toBe("6281222014410");
    expect(normalizePhone("+62 812 2201 4410")).toBe("6281222014410");
    expect(normalizePhone("6281222014410")).toBe("6281222014410");
    expect(normalizePhone("81222014410")).toBe("6281222014410");
    expect(normalizePhone("(021) 555-0192")).toBe("62215550192");
    expect(normalizePhone("")).toBeNull();
    for (const bad of ["12345", "+1 415 555 0100", "0812-abc", "0812", "0012345678"]) expect(() => normalizePhone(bad), bad).toThrow();
    expect(() => normalizePhone("021-555-0192", { mobile: true })).toThrow(/WhatsApp/);
    expect(waNumberOf({ whatsapp: "", phone: "021-555-0192" })).toBeNull();
    expect(waNumberOf({ whatsapp: "0857-3302-1188", phone: "021-555-0192" })).toBe("6285733021188");
  });

  it("accepts NPWP with 15 or 16 digits only", () => {
    expect(normalizeNpwp("01.234.567.8-901.000")).toBe("012345678901000");
    expect(normalizeNpwp("0123 4567 8901 2345")).toBe("0123456789012345");
    expect(normalizeNpwp(" ")).toBe("");
    expect(() => normalizeNpwp("1234567890")).toThrow(/15 atau 16/);
    expect(() => normalizeNpwp("01.234.567.8-901.00A")).toThrow();
    expect(formatNpwp("012345678901000")).toBe("01.234.567.8-901.000");
  });
});

describe("sending a PO", () => {
  const db = mini([], [sup("s1", { contact: "Bu Sari & Tim", paymentTermsDays: 30 })]);
  const order = po("x", { number: "PO-2611-0007", expectedAt: "2026-11-30T03:00:00Z", note: "Kirim pagi #2", lines: [{ sku: "A", qty: 12, unitCost: 15000, receivedQty: 0 }] });

  it("builds a concise message with PO no., items, qty, total, date and terms, and no app link", () => {
    const text = poMessage(db, order, db.suppliers![0], "Toko Maju");
    expect(text).toContain("Halo Bu Sari & Tim,");
    expect(text).toContain("Pesanan pembelian PO-2611-0007 dari Toko Maju:");
    expect(text).toContain("1. Barang A (A) x 12 @ Rp 15.000 = Rp 180.000");
    expect(text).toContain("Total: 12 unit, Rp 180.000");
    expect(text).toContain("Mohon dikirim paling lambat 30 Nov 2026.");
    expect(text).toContain("Pembayaran: Tempo 30 hari.");
    expect(text).not.toMatch(/https?:| /);
  });

  it("encodes the text for wa.me and mailto (spaces, &, #, line breaks, non-ASCII)", () => {
    const text = "Halo & salam #1\nTotal: Rp 1.000 – ok";
    const wa = waLink("6281222014410", text);
    expect(wa).toBe("https://wa.me/6281222014410?text=Halo%20%26%20salam%20%231%0ATotal%3A%20Rp%201.000%20%E2%80%93%20ok");
    expect(decodeURIComponent(new URL(wa).searchParams.get("text")!)).toBe(text);
    expect(() => waLink("0812", text)).toThrow();

    const mail = mailtoLink("order@pemasok.example", poSubject(order, "Toko & Co"), text);
    expect(mail.startsWith("mailto:order@pemasok.example?subject=Pesanan%20pembelian%20PO-2611-0007%20-%20Toko%20%26%20Co&body=")).toBe(true);
    expect(mail).toContain("%231%0D%0ATotal"); // CRLF line breaks per RFC 6068
    expect(mail).not.toContain("+");
    expect(() => mailtoLink("a@b.c?cc=x@y.z", "s", "b")).toThrow(/Email/);
  });
});

it("payable math ignores time of day past midnight WIB", () => {
  const p = po("m", { status: "received", termsDays: 1, lines: [{ sku: "A", qty: 1, unitCost: 1000, receivedQty: 1 }], receipts: [rcv("2026-11-20T17:30:00Z", 1)] }); // 21 Nov 00:30 WIB
  expect(poPayable(mini([p]), p, new Date(NOW.getTime() - DAY)).dueDate).toBe("2026-11-22");
});
