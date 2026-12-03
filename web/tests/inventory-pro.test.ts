import { beforeEach, describe, expect, it } from "vitest";
import * as bc from "@/lib/inventory/barcodes";
import * as lots from "@/lib/inventory/lots";
import * as reorder from "@/lib/inventory/reorder";
import * as uom from "@/lib/inventory/uom";
import { allocate, effectiveMethod, splitAmount } from "@/lib/inventory/allocation";
import type { DB } from "@/lib/types";
import { addOrder, expectInvariants, freshApp, orderOf, rowOf, type App } from "./helpers";

const SERUM = "SRM-NIA-30";
const TUMBLER = "TMB-STL-500";
const lotQty = (db: DB, sku: string, wh: string) => (db.lots ?? []).filter((l) => l.sku === sku && l.warehouseId === wh).reduce((a, l) => a + l.qty, 0);
const lot = (db: DB, sku: string, wh: string, no: string) => (db.lots ?? []).find((l) => l.sku === sku && l.warehouseId === wh && l.lotNo === no);

let app: App;
beforeEach(async () => {
  app = await freshApp();
});

// ---------------------------------------------------------------------------------------------------
describe("units of measure", () => {
  it("converts purchase units to base units and back", () => {
    const p = { purchaseUnits: [{ name: "karton", factor: 24 }], unit: undefined };
    expect(uom.toBase(p, { qty: 2, unitCost: 100000, uom: "karton" })).toEqual({ qty: 48, unitCost: 4166.6667, uom: "karton", uomFactor: 24, packCost: 100000 });
    expect(uom.toBase(p, { qty: 5, unitCost: 3000, uom: "pcs" })).toEqual({ qty: 5, unitCost: 3000 });
    expect(() => uom.toBase(p, { qty: 1, unitCost: 1, uom: "dus" })).toThrow(/tidak dikenal/);
    expect(uom.lineValue(48, 100000 / 24)).toBe(200000);
    expect(uom.formatPacks(50, { name: "karton", factor: 24 })).toBe("2 karton + 2 pcs");
    expect(uom.roundUpToPack(25, 12)).toBe(36);
  });

  it("validates purchase units", () => {
    expect(uom.cleanPurchaseUnits([{ name: " Karton ", factor: 24 }, { name: "", factor: 0 }])).toEqual([{ name: "karton", factor: 24 }]);
    expect(() => uom.cleanPurchaseUnits([{ name: "karton", factor: 1 }])).toThrow(/2 sampai/);
    expect(() => uom.cleanPurchaseUnits([{ name: "pcs", factor: 10 }])).toThrow(/satuan dasar/);
    expect(() => uom.cleanPurchaseUnits([{ name: "lusin", factor: 12 }, { name: "LUSIN", factor: 12 }])).toThrow(/dua kali/);
  });

  it("orders per karton, receives in base units and keeps the weighted-average HPP per base unit", async () => {
    const po = await import("@/lib/inventory/purchasing");
    const ps = await import("@/lib/inventory/product-settings");
    ps.setPurchaseUnits("TAS-TOTE-CNV", { unit: "pcs", units: [{ name: "karton", factor: 24 }] });
    const order = po.createPurchaseOrder({ supplierId: "sup_aksesori", warehouseId: "wh_jkt", lines: [{ sku: "TAS-TOTE-CNV", qty: 2, unitCost: 100000, uom: "karton" }] });
    expect(order.lines[0]).toMatchObject({ qty: 48, uom: "karton", uomFactor: 24, packCost: 100000 });
    expect(po.poTotal(order)).toBe(200000);
    expect(uom.describeLineQty(app.db(), order.lines[0])).toBe("2 karton (48 pcs)");
    po.placePurchaseOrder(order.id);
    const before = app.db().stock.filter((s) => s.sku === "TAS-TOTE-CNV").reduce((a, s) => a + s.onHand, 0);
    const oldCost = app.db().products.find((p) => p.sku === "TAS-TOTE-CNV")!.cost;
    const jkt = rowOf(app.db(), "TAS-TOTE-CNV", "wh_jkt").onHand;
    await po.receivePurchaseOrder(order.id, { warehouseId: "wh_jkt", lines: [{ sku: "TAS-TOTE-CNV", qty: 48 }] });
    expect(rowOf(app.db(), "TAS-TOTE-CNV", "wh_jkt").onHand).toBe(jkt + 48);
    expect(app.db().products.find((p) => p.sku === "TAS-TOTE-CNV")!.cost).toBe(Math.round((before * oldCost + 200000) / (before + 48)));
    const { poPayable } = await import("@/lib/inventory/payables");
    const saved = app.db().purchaseOrders!.find((p) => p.id === order.id)!;
    expect(poPayable(app.db(), saved)).toMatchObject({ received: 200000, payable: 200000 });
    const { poMessage } = await import("@/lib/inventory/po-send");
    expect(poMessage(app.db(), saved, undefined, "Toko")).toContain("2 karton (48 pcs)");
  });

  it("adds a draft line in a purchase unit priced from the base-unit price list", async () => {
    const po = await import("@/lib/inventory/purchasing");
    const draft = po.createPurchaseOrder({ supplierId: "sup_aksesori", warehouseId: "wh_jkt", lines: [] });
    po.addPoLine(draft.id, { sku: "KOS-ANKLE-3P", qty: 3, uom: "lusin" });
    const l = app.db().purchaseOrders!.find((p) => p.id === draft.id)!.lines[0];
    expect(l).toMatchObject({ qty: 36, unitCost: 11500, uom: "lusin", packCost: 138000 });
  });

  it("restock POs use whole packs of the default purchase unit", async () => {
    const po = await import("@/lib/inventory/purchasing");
    const [made] = po.createPosFromSuggestions([{ sku: "KOS-ANKLE-3P", qty: 24, supplierId: "sup_aksesori" }], "wh_jkt");
    expect(made.lines[0]).toMatchObject({ qty: 24, uom: "lusin", uomFactor: 12 });
  });
});

// ---------------------------------------------------------------------------------------------------
describe("lots and expiry", () => {
  it("seed keeps Σ lots = on hand for the tracked cosmetic", () => {
    for (const w of app.db().warehouses) expect(lotQty(app.db(), SERUM, w.id)).toBe(rowOf(app.db(), SERUM, w.id).onHand);
  });

  it("suggests FEFO and records the lots that left when the order ships", async () => {
    const plan = lots.fefoPlan(app.db(), SERUM, "wh_jkt", 10);
    expect(plan.picks.map((p) => [p.lotNo, p.qty])).toEqual([["SN2405A", 6], ["SN2406B", 4]]);
    const id = addOrder(app, [{ sku: SERUM, qty: 8 }], { warehouseId: "wh_jkt" });
    await app.erp.changeOrderStatus([id], "to_process");
    await app.erp.changeOrderStatus([id], "cancelled");
    expect(lot(app.db(), SERUM, "wh_jkt", "SN2405A")!.qty).toBe(6);
    const id2 = addOrder(app, [{ sku: SERUM, qty: 8 }], { warehouseId: "wh_jkt" });
    await app.erp.changeOrderStatus([id2], "to_process");
    app.dbm.writeDB((db) => void (orderOf(db, id2).status = "ready_to_ship"));
    await app.erp.changeOrderStatus([id2], "shipped");
    expect(orderOf(app.db(), id2).lotPicks).toEqual([{ sku: SERUM, lotNo: "SN2405A", expiry: expect.any(String), qty: 6 }, { sku: SERUM, lotNo: "SN2406B", expiry: expect.any(String), qty: 2 }]);
    expect(lot(app.db(), SERUM, "wh_jkt", "SN2405A")).toBeUndefined();
    expect(lotQty(app.db(), SERUM, "wh_jkt")).toBe(rowOf(app.db(), SERUM, "wh_jkt").onHand);
    expect(app.db().movements.at(-1)!.note).toContain("SN2405A×6");
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("expired lots leave sellable stock and the marketplace push", async () => {
    const db = app.db();
    const s = app.erp.stockOf(db, SERUM);
    expect(s.available).toBe(s.onHand - s.reserved - 4); // SN2403X in Surabaya is marked expired
    expect(app.erp.pushQty(db, SERUM)).toBe(s.available);
    expect(db.listings.find((l) => l.id === "ls_srm_1")!.stock).toBe(app.erp.pushQty(db, SERUM));
    // A lot whose date passed is expired too, without any mark.
    const yesterday = lots.today(Date.now() - 86400000);
    await app.erp.adjustStock({ sku: SERUM, warehouseId: "wh_jkt", mode: "in", qty: 5, note: "", lotNo: "OLD1", expiry: yesterday });
    expect(app.erp.stockOf(app.db(), SERUM).available).toBe(s.available);
    expect(lots.expiredQty(app.db(), SERUM)).toBe(9);
    expect(lots.expiryReport(app.db(), 30).filter((r) => r.state === "expired").map((r) => r.lotNo).sort()).toEqual(["OLD1", "SN2403X"]);
    expect(lots.expiryAlert(app.db())).toMatchObject({ expired: 2, expiring: 1 });
    // Marking a lot expired by hand also takes it out, and the listing is pushed again.
    const ps = await import("@/lib/inventory/product-settings");
    await ps.markLotExpired(SERUM, "wh_jkt", "SN2405A", true);
    expect(app.erp.stockOf(app.db(), SERUM).available).toBe(s.available - 6);
    expect(app.db().listings.find((l) => l.id === "ls_srm_1")!.stock).toBe(app.erp.pushQty(app.db(), SERUM));
    // Shipping never picks an expired lot while a sellable one is left.
    const id = addOrder(app, [{ sku: SERUM, qty: 3 }], { warehouseId: "wh_jkt" });
    await app.erp.changeOrderStatus([id], "to_process");
    app.dbm.writeDB((d) => void (orderOf(d, id).status = "ready_to_ship"));
    await app.erp.changeOrderStatus([id], "shipped");
    expect(orderOf(app.db(), id).lotPicks!.map((p) => p.lotNo)).toEqual(["SN2406B"]);
  });

  it("receiving a tracked product requires lot and expiry, then books the lot", async () => {
    const po = await import("@/lib/inventory/purchasing");
    const order = po.createPurchaseOrder({ supplierId: "sup_kosmetik", warehouseId: "wh_jkt", lines: [{ sku: SERUM, qty: 1, unitCost: 720000, uom: "karton" }] });
    po.placePurchaseOrder(order.id);
    await expect(po.receivePurchaseOrder(order.id, { warehouseId: "wh_jkt", lines: [{ sku: SERUM, qty: 24 }] })).rejects.toThrow(/lot wajib/);
    await expect(po.receivePurchaseOrder(order.id, { warehouseId: "wh_jkt", lines: [{ sku: SERUM, qty: 24, lotNo: "NEW-7" }] })).rejects.toThrow(/kedaluwarsa wajib/);
    await expect(po.receivePurchaseOrder(order.id, { warehouseId: "wh_jkt", lines: [{ sku: SERUM, qty: 24, lotNo: "SN2406B", expiry: "2030-01-01" }] })).rejects.toThrow(/sudah tercatat/);
    await po.receivePurchaseOrder(order.id, { warehouseId: "wh_jkt", lines: [{ sku: SERUM, qty: 24, lotNo: "new-7", expiry: "2028-06-30" }] });
    expect(lot(app.db(), SERUM, "wh_jkt", "NEW-7")).toMatchObject({ qty: 24, expiry: "2028-06-30" });
    expect(app.db().purchaseOrders!.find((p) => p.id === order.id)!.receipts[0].lines[0]).toMatchObject({ lotNo: "NEW-7", expiry: "2028-06-30" });
    expect(lotQty(app.db(), SERUM, "wh_jkt")).toBe(rowOf(app.db(), SERUM, "wh_jkt").onHand);
  });

  it("transfers lot by lot and keeps the expired mark", async () => {
    await app.erp.transferStock({ sku: SERUM, from: "wh_sby", to: "wh_jkt", qty: 3, lotNo: "SN2403X" });
    expect(lot(app.db(), SERUM, "wh_jkt", "SN2403X")).toMatchObject({ qty: 3, expiredAt: expect.any(String) });
    await app.erp.transferStock({ sku: SERUM, from: "wh_sby", to: "wh_jkt", qty: 4 });
    expect(lot(app.db(), SERUM, "wh_sby", "SN2406B")!.qty).toBe(6); // FEFO over sellable lots
    for (const w of ["wh_jkt", "wh_sby"]) expect(lotQty(app.db(), SERUM, w)).toBe(rowOf(app.db(), SERUM, w).onHand);
    expect(lots.expiredQty(app.db(), SERUM)).toBe(4);
  });

  it("stocktake counts per lot and posts per lot; GS1 scans count the scanned lot", async () => {
    const so = await import("@/lib/inventory/stocktake");
    const st = so.createStocktake({ warehouseId: "wh_jkt", skus: [SERUM] });
    expect(st.lines[0].lots!.map((l) => l.lotNo).sort()).toEqual(["SN2405A", "SN2406B", "SN2409C"]);
    const gtin = `0${app.db().products.find((p) => p.sku === SERUM)!.barcode}`;
    so.scanCount(st.id, `(01)${gtin}(17)281231(10)SN2409C`);
    so.scanCount(st.id, `]C101${gtin}10SN2409C\u001d3023`);
    so.saveCounts(st.id, { [`${SERUM}@SN2405A`]: 5 });
    so.addStocktakeLot(st.id, SERUM, "FOUND-1", "2029-01-31");
    so.saveCounts(st.id, { [`${SERUM}@FOUND-1`]: 2 });
    expect(() => so.saveCounts(st.id, { [SERUM]: 3 })).toThrow(/per lot/);
    const before = rowOf(app.db(), SERUM, "wh_jkt").onHand;
    await so.postStocktake(st.id);
    // SN2405A 6→5, SN2409C 24→24 (1 + 23 scanned), FOUND-1 +2; SN2406B not counted, unchanged.
    expect(rowOf(app.db(), SERUM, "wh_jkt").onHand).toBe(before - 1 + 2);
    expect(lot(app.db(), SERUM, "wh_jkt", "SN2405A")!.qty).toBe(5);
    expect(lot(app.db(), SERUM, "wh_jkt", "SN2409C")!.qty).toBe(24);
    expect(lot(app.db(), SERUM, "wh_jkt", "FOUND-1")).toMatchObject({ qty: 2, expiry: "2029-01-31" });
    expect(lotQty(app.db(), SERUM, "wh_jkt")).toBe(rowOf(app.db(), SERUM, "wh_jkt").onHand);
  });

  it("returned goods go back to the lots they shipped from", async () => {
    const id = addOrder(app, [{ sku: SERUM, qty: 2 }], { warehouseId: "wh_jkt" });
    await app.erp.changeOrderStatus([id], "to_process");
    app.dbm.writeDB((d) => void (orderOf(d, id).status = "ready_to_ship"));
    await app.erp.changeOrderStatus([id], "shipped");
    await app.erp.changeOrderStatus([id], "completed");
    const rt = await import("@/lib/fulfilment/returns");
    const r = rt.createReturn({ orderId: id, reason: "Salah kirim", note: "", lines: [{ index: 0, qty: 2, condition: "sellable" }], refundAmount: 0 });
    await rt.receiveReturn(r.id);
    expect(lot(app.db(), SERUM, "wh_jkt", "SN2405A")!.qty).toBe(6);
    expect(lotQty(app.db(), SERUM, "wh_jkt")).toBe(rowOf(app.db(), SERUM, "wh_jkt").onHand);
  });

  it("switching tracking on puts existing stock in an opening lot; untracked SKUs never get lots", async () => {
    const ps = await import("@/lib/inventory/product-settings");
    await app.erp.adjustStock({ sku: "TAS-TOTE-CNV", warehouseId: "wh_jkt", mode: "in", qty: 2, note: "" });
    expect((app.db().lots ?? []).some((l) => l.sku === "TAS-TOTE-CNV")).toBe(false);
    ps.setTrackLots("TAS-TOTE-CNV", true);
    expect(lotQty(app.db(), "TAS-TOTE-CNV", "wh_jkt")).toBe(rowOf(app.db(), "TAS-TOTE-CNV", "wh_jkt").onHand);
    expect(lots.lotsFor(app.db(), "TAS-TOTE-CNV", "wh_jkt")[0].lotNo).toMatch(/^AWAL-/);
  });

  it("validates lot numbers and dates", () => {
    expect(lots.cleanLotNo(" ab-12 ")).toBe("AB-12");
    expect(() => lots.cleanLotNo("a b")).toThrow();
    expect(lots.cleanExpiry("2027-02-28")).toBe("2027-02-28");
    expect(() => lots.cleanExpiry("2027-02-30")).toThrow();
    expect(lots.lotState({ expiry: "2026-12-01", expiredAt: undefined }, "2026-12-03")).toBe("expired");
    expect(lots.lotState({ expiry: "2026-12-20", expiredAt: undefined }, "2026-12-03")).toBe("expiring");
    expect(lots.lotState({ expiry: null, expiredAt: undefined }, "2026-12-03")).toBe("unknown");
  });
});

// ---------------------------------------------------------------------------------------------------
describe("landed costs", () => {
  const bases = [
    { poId: "a", sku: "X", qty: 10, value: 100000, weight: 1000 },
    { poId: "a", sku: "Y", qty: 30, value: 50000, weight: 0 },
    { poId: "b", sku: "Z", qty: 20, value: 50000, weight: 3000 },
  ];

  it("splits in whole rupiah that always add up", () => {
    expect(splitAmount(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(splitAmount(0, [1, 2])).toEqual([0, 0]);
    expect(splitAmount(50, [0, 0])).toEqual([0, 0]);
    for (const amount of [1, 7, 99999, 1234567]) expect(splitAmount(amount, [3, 7, 11, 13]).reduce((a, n) => a + n, 0)).toBe(amount);
  });

  it("allocates by value, quantity and weight (weight falls back when no product has one)", () => {
    expect(allocate(bases, 20000, "value").lines.map((l) => l.amount)).toEqual([10000, 5000, 5000]);
    expect(allocate(bases, 60000, "quantity").lines.map((l) => l.amount)).toEqual([10000, 30000, 20000]);
    expect(allocate(bases, 40000, "weight").lines.map((l) => l.amount)).toEqual([10000, 0, 30000]);
    const noWeight = bases.map((b) => ({ ...b, weight: 0 }));
    expect(effectiveMethod(noWeight, "weight")).toBe("value");
    expect(effectiveMethod(noWeight.map((b) => ({ ...b, value: 0 })), "weight")).toBe("quantity");
  });

  it("posting adds the share to HPP from the posting date, logs a valuation movement and creates a payable", async () => {
    const lc = await import("@/lib/inventory/landed-costs");
    const draft = lc.saveLandedCost({ date: lots.today(), poIds: ["po_seed_1", "po_seed_6"], method: "quantity", lines: [{ kind: "freight", label: "", amount: 54000 }, { kind: "duty", label: "Bea masuk", amount: 0 }], vendorId: "sup_kargo", note: "" }, "Tester");
    expect(draft.lines).toEqual([{ kind: "freight", label: "Ongkir pemasok", amount: 54000 }]);
    expect(draft.termsDays).toBe(14);
    const cost = (sku: string) => app.db().products.find((p) => p.sku === sku)!.cost;
    const onHand = (sku: string) => app.db().stock.filter((s) => s.sku === sku).reduce((a, s) => a + Math.max(0, s.onHand), 0);
    const gms = { cost: cost("GMS-RAYON-SAGE"), onHand: onHand("GMS-RAYON-SAGE") };
    const top = { cost: cost("TOP-BUCKET-HTM"), onHand: onHand("TOP-BUCKET-HTM") };
    // 30 gamis + 24 topi received: 54.000 by quantity = 30.000 + 24.000.
    const preview = lc.lcAllocation(app.db(), app.db().landedCosts!.find((x) => x.id === draft.id)!);
    expect(preview.lines.map((l) => [l.sku, l.amount])).toEqual([["GMS-RAYON-SAGE", 30000], ["TOP-BUCKET-HTM", 24000]]);
    expect(cost("GMS-RAYON-SAGE")).toBe(gms.cost); // preview changes nothing
    lc.postLandedCost(draft.id);
    expect(cost("GMS-RAYON-SAGE")).toBe(Math.round((gms.onHand * gms.cost + 30000) / gms.onHand));
    expect(cost("TOP-BUCKET-HTM")).toBe(Math.round((top.onHand * top.cost + 24000) / top.onHand));
    const mv = app.db().movements.filter((m) => m.reason === "landed_cost" && m.note.startsWith(draft.number));
    expect(mv.map((m) => [m.sku, m.delta, m.valueDelta])).toEqual([["GMS-RAYON-SAGE", 0, 30000], ["TOP-BUCKET-HTM", 0, 24000]]);
    expect(() => lc.postLandedCost(draft.id)).toThrow(/sudah diposting/);
    expect(() => lc.saveLandedCost({ id: draft.id, date: lots.today(), poIds: ["po_seed_1"], method: "value", lines: [{ kind: "other", label: "x", amount: 1 }], vendorId: null, note: "" }, "T")).toThrow(/tidak bisa diubah/);
    const posted = app.db().landedCosts!.find((x) => x.id === draft.id)!;
    expect(lc.lcPayable(posted)).toMatchObject({ total: 54000, outstanding: 54000, status: "unpaid" });
    expect(() => lc.recordLcPayment(draft.id, { date: lots.today(), amount: 60000, method: "transfer", reference: "", note: "" }, "T")).toThrow(/melebihi/);
    lc.recordLcPayment(draft.id, { date: lots.today(), amount: 54000, method: "transfer", reference: "BCA", note: "" }, "T");
    expect(lc.lcPayable(app.db().landedCosts!.find((x) => x.id === draft.id)!).status).toBe("paid");
    expect(lc.lcForPo(app.db(), "po_seed_1").find((x) => x.lc.id === draft.id)!.share).toBe(30000);
  });

  it("refuses POs without receipts and keeps HPP when everything was sold", async () => {
    const lc = await import("@/lib/inventory/landed-costs");
    expect(() => lc.saveLandedCost({ date: lots.today(), poIds: ["po_seed_3"], method: "value", lines: [{ kind: "freight", label: "", amount: 1000 }], vendorId: null, note: "" }, "T")).toThrow(/belum menerima/);
    app.dbm.writeDB((db) => { for (const r of db.stock) if (r.sku === "GMS-RAYON-SAGE") { r.onHand = 0; r.reserved = 0; } });
    const before = app.db().products.find((p) => p.sku === "GMS-RAYON-SAGE")!.cost;
    const d = lc.saveLandedCost({ date: lots.today(), poIds: ["po_seed_1"], method: "value", lines: [{ kind: "freight", label: "", amount: 9000 }], vendorId: null, note: "" }, "T");
    lc.postLandedCost(d.id);
    expect(app.db().products.find((p) => p.sku === "GMS-RAYON-SAGE")!.cost).toBe(before);
    expect(app.db().landedCosts!.find((x) => x.id === d.id)!.allocations![0]).toMatchObject({ amount: 9000, onHand: 0 });
    expect(lc.lcPayable(app.db().landedCosts!.find((x) => x.id === d.id)!).total).toBe(0); // no vendor, no payable
  });
});

// ---------------------------------------------------------------------------------------------------
describe("reorder rules", () => {
  it("orders up to max when available + incoming < min, respecting MOQ and pack size", () => {
    expect(reorder.ruleNeed({ min: 10, max: 40 }, 4, 3)).toBe(33);
    expect(reorder.ruleNeed({ min: 10, max: 40 }, 4, 6)).toBe(0); // position 10 is not below min
    expect(reorder.applyMoqAndPack(10, 24, 12)).toBe(24);
    expect(reorder.applyMoqAndPack(30, 24, 12)).toBe(36);
    expect(reorder.applyMoqAndPack(5, undefined, undefined)).toBe(5);
    expect(reorder.applyMoqAndPack(0, 24, 12)).toBe(0);
    expect(() => reorder.validateRule(10, 5)).toThrow(/Maksimum/);
  });

  it("restock uses the rule for SKUs that have one and the forecast for the rest", async () => {
    const { restockPlan } = await import("@/lib/inventory/restock");
    // Socks: rule 24/96 in Jakarta, MOQ 36 at Rupa Aksesori, bought per lusin (12).
    app.dbm.writeDB((db) => { for (const r of db.stock) if (r.sku === "KOS-ANKLE-3P") { r.onHand = r.warehouseId === "wh_jkt" ? 10 : 50; r.reserved = 0; } });
    const row = restockPlan(app.db()).find((r) => r.sku === "KOS-ANKLE-3P")!;
    expect(row.basis).toBe("rule");
    expect(row.rule!.perWarehouse).toEqual([{ warehouseId: "wh_jkt", min: 24, max: 96, available: 10, incoming: 0, need: 86 }]);
    expect(row.suggestQty).toBe(96); // 86 → whole lusin
    expect(typeof row.forecastQty).toBe("number");
    const other = restockPlan(app.db()).find((r) => r.sku === "CLN-CHINO-KRM-32")!;
    expect(other.basis).toBe("forecast");
    expect(other.suggestQty).toBe(other.forecastQty);
    expect(restockPlan(app.db()).find((r) => r.sku === TUMBLER)!.suggestQty).toBe(0); // dropship
  });

  it("saves rules per warehouse and validates them", async () => {
    const ps = await import("@/lib/inventory/product-settings");
    expect(ps.saveReorderRules([{ sku: "TAS-TOTE-CNV", warehouseId: "wh_sby", min: 5, max: 20 }])).toBe(2);
    expect(reorder.rulesFor(app.db(), "TAS-TOTE-CNV").map((r) => r.warehouseId).sort()).toEqual(["wh_jkt", "wh_sby"]);
    expect(() => ps.saveReorderRules([{ sku: "TAS-TOTE-CNV", warehouseId: "wh_sby", min: 5, max: null }])).toThrow(/keduanya/);
    expect(() => ps.saveReorderRules([{ sku: TUMBLER, warehouseId: "wh_jkt", min: 1, max: 2 }])).toThrow(/tidak punya stok/);
    ps.saveReorderRules([{ sku: "TAS-TOTE-CNV", warehouseId: "wh_sby", min: null, max: null }]);
    expect(reorder.rulesFor(app.db(), "TAS-TOTE-CNV")).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------------------------------
describe("dropship", () => {
  it("orders with dropship lines reserve no own stock and go to the supplier's dropship PO", async () => {
    const db0 = app.db();
    const tasBefore = rowOf(db0, "TAS-TOTE-CNV", "wh_jkt");
    const rowsBefore = JSON.stringify(db0.stock.filter((s) => s.sku === TUMBLER));
    const declared = db0.products.find((p) => p.sku === TUMBLER)!.dropship!.qty;
    expect(app.erp.pushQty(db0, TUMBLER)).toBe(declared);
    const id = addOrder(app, [{ sku: TUMBLER, qty: 2 }, { sku: "TAS-TOTE-CNV", qty: 1 }], { storeId: "st_tiktok_1" });
    await app.erp.changeOrderStatus([id], "to_process");
    let db = app.db();
    expect(rowOf(db, "TAS-TOTE-CNV", "wh_jkt").reserved).toBe(tasBefore.reserved + 1); // normal line unchanged
    expect(JSON.stringify(db.stock.filter((s) => s.sku === TUMBLER))).toBe(rowsBefore);
    expect(orderOf(db, id).items[0].dropship).toBe("sup_aksesori");
    const dpo = db.purchaseOrders!.find((p) => p.id === "po_seed_ds_1")!; // appended to the open draft
    expect(dpo.lines.filter((l) => l.orderId === id)).toEqual([{ sku: TUMBLER, qty: 2, unitCost: 38000, receivedQty: 0, orderId: id }]);
    expect(dpo.dropship!.orderIds).toContain(id);
    expect(db.products.find((p) => p.sku === TUMBLER)!.dropship!.qty).toBe(declared - 2);
    expect(db.listings.find((l) => l.id === "ls_tmb_1")!.stock).toBe(declared - 2);
    expectInvariants(db, app.erp.pushQty);

    // The PO cannot be received into stock; the supplier ships and the resi is recorded.
    const po = await import("@/lib/inventory/purchasing");
    const ds = await import("@/lib/inventory/dropship");
    expect(() => ds.recordDropshipShipment(dpo.id, { orderId: id, trackingNo: "JX1234567", courier: "J&T" }, "T")).toThrow(/Pesan PO/);
    po.placePurchaseOrder(dpo.id);
    await expect(po.receivePurchaseOrder(dpo.id, { warehouseId: "wh_jkt", lines: [{ sku: TUMBLER, qty: 2 }] })).rejects.toThrow(/dropship/);
    const movesBefore = app.db().movements.length;
    ds.recordDropshipShipment(dpo.id, { orderId: id, trackingNo: "jx1234567", courier: "J&T" }, "T");
    db = app.db();
    expect(orderOf(db, id).trackingNo).toBe("JX1234567");
    expect(db.movements.length).toBe(movesBefore);
    const placed = db.purchaseOrders!.find((p) => p.id === dpo.id)!;
    expect(placed.status).toBe("partial"); // the seeded order is still waiting
    const { poPayable } = await import("@/lib/inventory/payables");
    expect(poPayable(db, placed).received).toBe(76000);

    // Shipping the order deducts the own-stock line only.
    app.dbm.writeDB((d) => void (orderOf(d, id).status = "ready_to_ship"));
    await app.erp.changeOrderStatus([id], "shipped");
    db = app.db();
    expect(db.movements.filter((m) => m.sku === TUMBLER && m.reason === "order_shipped")).toHaveLength(0);
    expect(rowOf(db, "TAS-TOTE-CNV", "wh_jkt").onHand).toBe(tasBefore.onHand - 1);
    expectInvariants(db, app.erp.pushQty);
  });

  it("cancelling gives the quantity back and removes the lines; the seed order is packed without the dropship line", async () => {
    const id = addOrder(app, [{ sku: TUMBLER, qty: 3 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    const declared = app.db().products.find((p) => p.sku === TUMBLER)!.dropship!.qty;
    await app.erp.changeOrderStatus([id], "cancelled");
    const db = app.db();
    expect(db.products.find((p) => p.sku === TUMBLER)!.dropship!.qty).toBe(declared + 3);
    expect(db.purchaseOrders!.find((p) => p.id === "po_seed_ds_1")!.lines.some((l) => l.orderId === id)).toBe(false);
    const { packLines } = await import("@/lib/fulfilment/packing");
    expect(packLines(orderOf(db, "od_seed_ds_1"), db.products)).toEqual([]);
    const { pickList } = await import("@/lib/fulfilment/waves");
    expect(pickList(db, ["od_seed_ds_1"]).flatMap((g) => g.lines)).toEqual([]);
  });

  it("refuses dropship while own stock is reserved, for bundles and components", async () => {
    const ds = await import("@/lib/inventory/dropship");
    const id = addOrder(app, [{ sku: "TAS-TOTE-CNV", qty: 1 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    expect(() => ds.setDropship("TAS-TOTE-CNV", { supplierId: "sup_aksesori", qty: 5, source: "manual" })).toThrow(/masih memesan/);
    expect(() => ds.setDropship("BDL-KAO-HTM-NAV", { supplierId: "sup_aksesori", qty: 5, source: "manual" })).toThrow(/Bundle/);
    expect(() => ds.setDropship("KAO-BSC-HTM-L", { supplierId: "sup_aksesori", qty: 5, source: "manual" })).toThrow(/bundle/);
    expect(() => ds.setDropship("JAM-ANLG-SLV", { supplierId: "nope", qty: 5, source: "manual" })).toThrow(/pemasok/);
    ds.setDropship("JAM-ANLG-SLV", { supplierId: "sup_aksesori", qty: 7, source: "manual" });
    expect(app.erp.pushQty(app.db(), "JAM-ANLG-SLV")).toBe(7);
  });
});

// ---------------------------------------------------------------------------------------------------
describe("production (BoM)", () => {
  it("consumes components, produces real stock and sets HPP = Σ component HPP + extra cost", async () => {
    const mo = await import("@/lib/inventory/production");
    const db0 = app.db();
    const bom = mo.bomFor(db0, "HMP-HIJ-BOX")!;
    const cost = (sku: string) => app.db().products.find((p) => p.sku === sku)!.cost;
    const unit = cost("HIJ-VOAL-MOCCA") + cost("DMP-KULIT-CKL") + 8500;
    expect(mo.bomUnitCost(db0, bom)).toBe(unit);
    const avail = mo.bomAvailability(db0, bom, "wh_jkt");
    expect(avail.maxProducible).toBe(Math.min(...avail.lines.map((l) => l.available)));
    const h = rowOf(db0, "HIJ-VOAL-MOCCA", "wh_jkt").onHand, d = rowOf(db0, "DMP-KULIT-CKL", "wh_jkt").onHand, f = rowOf(db0, "HMP-HIJ-BOX", "wh_jkt").onHand;
    const fCost = cost("HMP-HIJ-BOX");
    const order = mo.createProduction({ bomId: bom.id, qty: 3, warehouseId: "wh_jkt" }, "T");
    await mo.completeProduction(order.id);
    const db = app.db();
    expect(rowOf(db, "HIJ-VOAL-MOCCA", "wh_jkt").onHand).toBe(h - 3);
    expect(rowOf(db, "DMP-KULIT-CKL", "wh_jkt").onHand).toBe(d - 3);
    expect(rowOf(db, "HMP-HIJ-BOX", "wh_jkt").onHand).toBe(f + 3);
    expect(cost("HMP-HIJ-BOX")).toBe(Math.round((f * fCost + 3 * unit) / (f + 3)));
    const done = db.productions!.find((m) => m.id === order.id)!;
    expect(done).toMatchObject({ status: "done", unitCost: unit });
    expect(db.movements.filter((m) => m.reason === "production" && m.note.includes(order.number)).map((m) => [m.sku, m.delta])).toEqual([["HIJ-VOAL-MOCCA", -3], ["DMP-KULIT-CKL", -3], ["HMP-HIJ-BOX", 3]]);
    await expect(mo.completeProduction(order.id)).rejects.toThrow(/sudah selesai/);
    expectInvariants(db, app.erp.pushQty);
  });

  it("refuses a run without enough components and validates recipes", async () => {
    const mo = await import("@/lib/inventory/production");
    const bom = mo.bomFor(app.db(), "HMP-HIJ-BOX")!;
    const order = mo.createProduction({ bomId: bom.id, qty: 100000, warehouseId: "wh_jkt" }, "T");
    const before = JSON.stringify(app.db().stock);
    await expect(mo.completeProduction(order.id)).rejects.toThrow(/Bahan kurang/);
    expect(JSON.stringify(app.db().stock)).toBe(before);
    expect(() => mo.saveBom({ sku: "HMP-HIJ-BOX", components: [{ sku: "HMP-HIJ-BOX", qty: 1 }], extraCost: 0, note: "" })).toThrow(/bahannya sendiri/);
    expect(() => mo.saveBom({ sku: "HMP-HIJ-BOX", components: [{ sku: TUMBLER, qty: 1 }], extraCost: 0, note: "" })).toThrow(/dropship/);
    expect(() => mo.saveBom({ sku: "HMP-HIJ-BOX", components: [{ sku: "BDL-KAO-HTM-NAV", qty: 1 }], extraCost: 0, note: "" })).toThrow(/bundle/);
    expect(() => mo.saveBom({ sku: "HIJ-VOAL-MOCCA", components: [{ sku: "HMP-HIJ-BOX", qty: 1 }], extraCost: 0, note: "" })).toThrow(/berputar/);
  });

  it("takes lot-tracked components FEFO and needs a lot for a tracked finished SKU", async () => {
    const mo = await import("@/lib/inventory/production");
    const ps = await import("@/lib/inventory/product-settings");
    const bom = mo.saveBom({ sku: "TAS-TOTE-CNV", components: [{ sku: SERUM, qty: 2 }], extraCost: 1000, note: "" });
    const a = mo.createProduction({ bomId: bom.id, qty: 4, warehouseId: "wh_jkt" }, "T");
    await mo.completeProduction(a.id);
    expect(app.db().productions!.find((m) => m.id === a.id)!.consumed![0].lots).toEqual([{ lotNo: "SN2405A", qty: 6 }, { lotNo: "SN2406B", qty: 2 }]);
    ps.setTrackLots("TAS-TOTE-CNV", true);
    const b = mo.createProduction({ bomId: bom.id, qty: 1, warehouseId: "wh_jkt" }, "T");
    await expect(mo.completeProduction(b.id)).rejects.toThrow(/lot wajib/);
    await mo.completeProduction(b.id, { lotNo: "TOTE-1", expiry: "2030-01-01" });
    expect(lot(app.db(), "TAS-TOTE-CNV", "wh_jkt", "TOTE-1")!.qty).toBe(1);
  });
});

// ---------------------------------------------------------------------------------------------------
describe("barcodes and GS1", () => {
  it("computes and checks EAN-13 / UPC-A check digits", () => {
    expect(bc.gtinCheckDigit("400638133393")).toBe(1);
    expect(bc.isValidEan13("4006381333931")).toBe(true);
    expect(bc.isValidEan13("4006381333932")).toBe(false);
    expect(bc.isValidUpcA("036000291452")).toBe(true);
    expect(bc.isValidUpcA("036000291453")).toBe(false);
    expect(bc.isValidGtin("96385074")).toBe(true); // EAN-8
    expect(bc.validateBarcode("4006381333931")).toEqual({ code: "4006381333931", type: "ean13" });
    expect(() => bc.validateBarcode("4006381333932")).toThrow(/seharusnya 4006381333931/);
    expect(() => bc.validateBarcode("036000291453")).toThrow(/UPC-A/);
    expect(bc.validateBarcode("sku-123", "code128")).toEqual({ code: "SKU-123", type: "code128" });
    expect(() => bc.validateBarcode("é", "code128")).toThrow();
  });

  it("generates internal EAN-13 codes from a prefix, skipping used ones", () => {
    const a = bc.generateEan13("200", []);
    expect(a).toBe("2000000000015");
    expect(bc.isValidEan13(a)).toBe(true);
    expect(bc.generateEan13("200", [a])).toBe("2000000000022");
    expect(() => bc.generateEan13("2x", [])).toThrow();
  });

  it("encodes EAN-13 and Code 128 bar patterns", () => {
    const m = bc.ean13Modules("4006381333931");
    expect(m).toHaveLength(95);
    expect(m.startsWith("101") && m.endsWith("101") && m.slice(45, 50) === "01010").toBe(true);
    expect(bc.ean13Modules("036000291452")).toBe(bc.ean13Modules("0036000291452"));
    for (const p of bc.CODE128_PATTERNS.slice(0, 106)) expect([...p].reduce((a, w) => a + Number(w), 0)).toBe(11);
    expect(new Set(bc.CODE128_PATTERNS).size).toBe(107);
    expect(bc.code128Values("AB")).toEqual([104, 33, 34, (104 + 33 + 34 * 2) % 103, 106]);
    expect(bc.code128Values("1234")).toEqual([105, 12, 34, (105 + 12 + 34 * 2) % 103, 106]);
    expect(bc.code128Modules("AB")).toHaveLength(11 * 4 + 13);
  });

  it("parses GS1-128 element strings (01 GTIN, 17 expiry, 10 lot, 30 count)", () => {
    expect(bc.parseGs1("(01)09506000134352(17)271231(10)abc123")).toMatchObject({ gtin: "09506000134352", expiry: "2027-12-31", lot: "ABC123" });
    expect(bc.parseGs1("]C1010950600013435210LOT9\u001d17271200")).toMatchObject({ gtin: "09506000134352", lot: "LOT9", expiry: "2027-12-31" });
    expect(bc.parseGs1("0109506000134352172802291099\u001d3012")).toMatchObject({ expiry: "2028-02-29", lot: "99", count: 12 });
    expect(bc.parseGs1("8997000000016")).toBeNull();
    expect(bc.parseGs1("TAS-TOTE-CNV")).toBeNull();
    expect(bc.gs1Date("271340")).toBeNull();
  });

  it("matches scans by barcode, GTIN-14 form or GS1 AI 01; packing and stocktake accept barcodes", async () => {
    const db = app.db();
    const serum = db.products.find((p) => p.sku === SERUM)!;
    expect(bc.matchBarcode(db.products, serum.barcode!)?.sku).toBe(SERUM);
    expect(bc.matchBarcode(db.products, `0${serum.barcode}`)?.sku).toBe(SERUM);
    expect(bc.matchBarcode(db.products, `(01)0${serum.barcode}(10)X1`)?.sku).toBe(SERUM);
    for (const p of db.products) if (p.barcode) expect(bc.isValidEan13(p.barcode), p.sku).toBe(true);
    const so = await import("@/lib/inventory/stocktake");
    expect(so.resolveCode(db, `0${db.products.find((p) => p.sku === "TAS-TOTE-CNV")!.barcode}`)?.sku).toBe("TAS-TOTE-CNV");
    const { packLines, applyScan } = await import("@/lib/fulfilment/packing");
    const lines = packLines({ items: [{ listingId: "", sku: "TAS-TOTE-CNV", name: "", qty: 1, price: 1 }] }, db.products);
    expect(applyScan(lines, {}, db.products.find((p) => p.sku === "TAS-TOTE-CNV")!.barcode!).result.kind).toBe("ok");
  });

  it("generates barcodes for products without one and rejects duplicates", async () => {
    const ps = await import("@/lib/inventory/product-settings");
    app.dbm.writeDB((db) => void delete db.products.find((p) => p.sku === "TAS-TOTE-CNV")!.barcode);
    expect(ps.generateMissingBarcodes(["TAS-TOTE-CNV", "TOP-BUCKET-HTM"])).toBe(1);
    expect(app.db().products.find((p) => p.sku === "TAS-TOTE-CNV")!.barcode).toBe("2000000000015");
    expect(() => ps.setBarcode("TOP-BUCKET-HTM", "2000000000015")).toThrow(/sudah dipakai/);
    expect(() => ps.setBarcode("TOP-BUCKET-HTM", "2000000000016")).toThrow(/Digit cek/);
  });
});
