import { beforeEach, describe, expect, it } from "vitest";
import { addOrder, expectInvariants, freshApp, orderOf, type App } from "./helpers";
import { applyScan, matchOrder, packLines, verifyPacking } from "@/lib/fulfilment/packing";

const A = "KAO-BSC-HTM-L", B = "TAS-TOTE-CNV", C = "HIJ-VOAL-MOCCA";

let app: App;
beforeEach(async () => {
  app = await freshApp();
});

async function paid(items: { sku: string | null; qty: number }[], warehouseId = "wh_jkt") {
  const id = addOrder(app, items, { warehouseId });
  await app.erp.changeOrderStatus([id], "to_process");
  return id;
}

describe("wave picking", () => {
  it("aggregates quantities per warehouse and SKU, sorted, with source orders", async () => {
    const { pickList } = await import("@/lib/fulfilment/waves");
    const o1 = await paid([{ sku: B, qty: 1 }, { sku: A, qty: 2 }]);
    const o2 = await paid([{ sku: A, qty: 1 }]);
    const o3 = await paid([{ sku: A, qty: 4 }], "wh_sby");
    const groups = pickList(app.db(), [o1, o2, o3]);
    expect(groups.map((g) => g.warehouseId)).toEqual(["wh_sby", "wh_jkt"]); // Gudang Cabang < Gudang Utama
    const jkt = groups.find((g) => g.warehouseId === "wh_jkt")!;
    expect(jkt.lines.map((l) => [l.sku, l.qty, l.orders.length])).toEqual([[A, 3, 2], [B, 1, 1]]);
    expect(groups.find((g) => g.warehouseId === "wh_sby")!.lines.map((l) => [l.sku, l.qty])).toEqual([[A, 4]]);
  });

  it("sorts pick lines by bin location (natural order), lines without a bin last", async () => {
    const { pickList } = await import("@/lib/fulfilment/waves");
    app.dbm.writeDB((db) => {
      db.bins = (db.bins ?? []).filter((b) => b.warehouseId !== "wh_jkt" || ![A, B, C].includes(b.sku));
      db.bins.push({ sku: B, warehouseId: "wh_jkt", code: "A-2" }, { sku: C, warehouseId: "wh_jkt", code: "A-10" });
    });
    const id = await paid([{ sku: A, qty: 1 }, { sku: C, qty: 1 }, { sku: B, qty: 1 }]);
    const lines = pickList(app.db(), [id])[0].lines;
    expect(lines.map((l) => [l.sku, l.bin])).toEqual([[B, "A-2"], [C, "A-10"], [A, null]]);
  });

  it("creates waves only from eligible orders not already in an open wave, and completes them", async () => {
    const waves = await import("@/lib/fulfilment/waves-server");
    const { waveCandidates, waveProgress } = await import("@/lib/fulfilment/waves");
    app.dbm.writeDB((db) => (db.waves = []));
    const o1 = await paid([{ sku: A, qty: 1 }]);
    const unpaid = addOrder(app, [{ sku: B, qty: 1 }]);
    const { wave, skipped } = waves.createWave([o1, unpaid]);
    expect(wave.orderIds).toEqual([o1]);
    expect(skipped).toBe(1);
    expect(waveCandidates(app.db()).some((o) => o.id === o1)).toBe(false);
    expect(() => waves.createWave([o1])).toThrow();
    waves.togglePickLine(wave.id, `wh_jkt|${A}`);
    expect(waveProgress(app.db(), app.db().waves![0])).toMatchObject({ lines: 1, picked: 1, units: 1 });
    waves.completeWave(wave.id);
    expect(app.db().waves![0].status).toBe("picked");
    expect(waveCandidates(app.db()).some((o) => o.id === o1)).toBe(true);
  });
});

describe("packing verification", () => {
  const order = { items: [{ listingId: "", sku: A, name: "Kaos", qty: 2, price: 1 }, { listingId: "", sku: B, name: "Tas", qty: 1, price: 1 }, { listingId: "", sku: A, name: "Kaos", qty: 1, price: 1 }] };
  const lines = packLines(order, [{ sku: A, name: "Kaos Hitam" }, { sku: B, name: "Tas Tote" }]);

  it("merges duplicate SKUs into one line", () => {
    expect(lines.map((l) => [l.sku, l.qty])).toEqual([[A, 3], [B, 1]]);
  });

  it("flags wrong items and over-scans without changing counts, completes when all scanned", () => {
    let counts = {};
    let r = applyScan(lines, counts, C);
    expect(r.result).toEqual({ kind: "wrong_item", code: C });
    expect(r.counts).toEqual({});
    for (let i = 0; i < 3; i++) ({ counts } = applyScan(lines, counts, ` ${A.toLowerCase()} `));
    r = applyScan(lines, counts, A);
    expect(r.result).toEqual({ kind: "over_scan", key: A });
    expect(r.counts).toEqual({ [A]: 3 });
    expect(verifyPacking(lines, counts)).toMatchObject({ complete: false, scanned: 3, total: 4, missing: [{ key: B, left: 1 }] });
    r = applyScan(lines, counts, B);
    expect(r.result).toEqual({ kind: "ok", key: B, done: true });
    expect(verifyPacking(lines, r.counts).complete).toBe(true);
    expect(verifyPacking(lines, { ...r.counts, [A]: 4 }).complete).toBe(false);
  });

  it("finds orders by order number or resi", () => {
    const os = [{ externalOrderId: "2611000123", trackingNo: "JNE999" }, { externalOrderId: "MNL-261118-001", trackingNo: null }];
    expect(matchOrder(os, " jne999 ")).toBe(os[0]);
    expect(matchOrder(os, "mnl-261118-001")).toBe(os[1]);
    expect(matchOrder(os, "zzz")).toBeUndefined();
  });

  it("completing a Perlu Diproses order marks it packed and arranges shipment; incomplete scans are refused", async () => {
    const ps = await import("@/lib/fulfilment/packing-server");
    const id = await paid([{ sku: A, qty: 2 }, { sku: B, qty: 1 }]);
    const ext = orderOf(app.db(), id).externalOrderId;
    const found = ps.lookupPackOrder(ext.toLowerCase());
    expect(found.order?.id).toBe(id);
    await expect(ps.completePacking(id, { [A]: 2 })).rejects.toThrow(/Belum lengkap/);
    await expect(ps.completePacking(id, { [A]: 3, [B]: 1 })).rejects.toThrow(/melebihi/);
    expect(orderOf(app.db(), id).status).toBe("to_process");
    const r = await ps.completePacking(id, { [A]: 2, [B]: 1 });
    expect(r.processed).toBe(true);
    const o = orderOf(app.db(), id);
    expect(o.status).toBe("ready_to_ship");
    expect(o.packedAt).toBeTruthy();
    expect(r.trackingNo).toBe(o.trackingNo);
    expectInvariants(app.db(), app.erp.pushQty);
    // A Siap Kirim order is only marked packed.
    const r2 = await ps.completePacking(id, { [A]: 2, [B]: 1 });
    expect(r2.processed).toBe(false);
    // Lookup by resi works and unpaid orders are refused.
    expect(ps.lookupPackOrder(o.trackingNo!).order?.id).toBe(id);
    const unpaid = addOrder(app, [{ sku: A, qty: 1 }]);
    expect(ps.lookupPackOrder(orderOf(app.db(), unpaid).externalOrderId).error).toMatch(/Belum Bayar/);
  });
});

describe("seeded fulfilment demo data", () => {
  it("keeps the stock invariants", () => {
    const db = app.db();
    expect(db.orders.some((o) => o.source === "manual")).toBe(true);
    expect(db.returns!.length).toBeGreaterThan(0);
    expect(db.waves!.length).toBe(1);
    expectInvariants(db, app.erp.pushQty, "seed");
  });
});
