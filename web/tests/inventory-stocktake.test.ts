import { beforeEach, describe, expect, it } from "vitest";
import { binOf, compareBins, sortByBin } from "@/lib/inventory/bins";
import { addOrder, expectInvariants, freshApp, rowOf, type App } from "./helpers";

const SKU = "TAS-TOTE-CNV";
const SKU2 = "TOP-BUCKET-HTM";
const WH = "wh_jkt";
let app: App;
let so: typeof import("@/lib/inventory/stocktake");
let loc: typeof import("@/lib/inventory/locations");
beforeEach(async () => {
  app = await freshApp();
  so = await import("@/lib/inventory/stocktake");
  loc = await import("@/lib/inventory/locations");
});

describe("stocktake", () => {
  it("counts (manual and scan), reviews differences and posts them as opname movements", async () => {
    const st = so.createStocktake({ warehouseId: WH, skus: [SKU, SKU2] });
    expect(st.lines.map((l) => l.sku)).toEqual([SKU, SKU2]);
    const r1 = rowOf(app.db(), SKU, WH), r2 = rowOf(app.db(), SKU2, WH);
    so.saveCounts(st.id, { [SKU]: r1.onHand + 3 });
    const barcode = app.db().products.find((p) => p.sku === SKU2)!.barcode!;
    for (let i = 0; i < r2.reserved + 2; i++) so.scanCount(st.id, i % 2 ? barcode : SKU2.toLowerCase());
    expect(() => so.scanCount(st.id, "NOPE")).toThrow(/tidak cocok/);
    const fresh = app.db().stocktakes!.find((s) => s.id === st.id)!;
    expect(so.stocktakeDiffs(app.db(), fresh).map((d) => [d.sku, d.delta])).toEqual([[SKU, 3], [SKU2, r2.reserved + 2 - r2.onHand]]);

    const mv0 = app.db().movements.length;
    await so.postStocktake(st.id);
    expect(rowOf(app.db(), SKU, WH).onHand).toBe(r1.onHand + 3);
    expect(rowOf(app.db(), SKU2, WH).onHand).toBe(r2.reserved + 2);
    const mv = app.db().movements.slice(mv0);
    expect(mv.every((m) => m.reason === "opname" && m.note === `Stock opname ${st.number}`)).toBe(true);
    expect(app.db().stocktakes!.find((s) => s.id === st.id)!.status).toBe("posted");
    await expect(so.postStocktake(st.id)).rejects.toThrow(/sudah diposting/);
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("refuses to post counts below reserved stock and changes nothing", async () => {
    await app.erp.adjustStock({ sku: SKU, warehouseId: WH, mode: "in", qty: 5, note: "" });
    const id = addOrder(app, [{ sku: SKU, qty: 4 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    const st = so.createStocktake({ warehouseId: WH, skus: [SKU, SKU2] });
    const reserved = rowOf(app.db(), SKU, WH).reserved;
    so.saveCounts(st.id, { [SKU]: reserved - 1, [SKU2]: 0 + rowOf(app.db(), SKU2, WH).reserved });
    const before = JSON.stringify(app.db().stock);
    await expect(so.postStocktake(st.id)).rejects.toThrow(new RegExp(`${SKU} \\(hitung ${reserved - 1}, dipesan ${reserved}\\)`));
    expect(JSON.stringify(app.db().stock)).toBe(before);
    expect(app.db().stocktakes!.find((s) => s.id === st.id)!.status).toBe("counting");
    so.saveCounts(st.id, { [SKU]: reserved });
    await so.postStocktake(st.id);
    expect(rowOf(app.db(), SKU, WH)).toEqual({ onHand: reserved, reserved });
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("skips uncounted lines, covers all physical SKUs by default and can be cancelled", async () => {
    const st = so.createStocktake({ warehouseId: "wh_sby" });
    expect(st.lines.length).toBe(app.db().products.filter((p) => !p.bundle).length);
    await expect(so.postStocktake(st.id)).rejects.toThrow(/Belum ada/);
    so.cancelStocktake(st.id);
    expect(() => so.saveCounts(st.id, { [SKU]: 1 })).toThrow(/sudah diposting atau dibatalkan/);
    expect(() => so.createStocktake({ warehouseId: WH, skus: ["BDL-KAO-HTM-NAV"] })).toThrow(/bundle/);
  });
});

describe("bin locations", () => {
  it("sets, normalizes, validates and clears bin codes", () => {
    expect(loc.setBins(WH, { [SKU]: " a-01-03 ", [SKU2]: "B-2" })).toBe(2);
    expect(binOf(app.db(), SKU, WH)).toBe("A-01-03");
    expect(() => loc.setBins(WH, { [SKU]: "A_01!" })).toThrow(/tidak valid/);
    loc.setBins(WH, { [SKU]: "" });
    expect(binOf(app.db(), SKU, WH)).toBeNull();
  });

  it("sorts picking items by bin naturally, unassigned last", () => {
    loc.setBins(WH, { [SKU]: "A-10", [SKU2]: "A-2", "KOS-ANKLE-3P": "" });
    const items = [{ sku: "KOS-ANKLE-3P" }, { sku: SKU }, { sku: SKU2 }];
    expect(sortByBin(app.db(), WH, items, (i) => i.sku).map((i) => i.sku)).toEqual([SKU2, SKU, "KOS-ANKLE-3P"]);
    expect(compareBins("A-2", "A-10")).toBeLessThan(0);
    expect(compareBins(null, "A-1")).toBeGreaterThan(0);
  });

  it("old databases without the new collections still load", async () => {
    const fs = await import("node:fs");
    const raw = JSON.parse(fs.readFileSync(app.file, "utf8"));
    for (const k of ["variantGroups", "suppliers", "purchaseOrders", "stocktakes", "bins"]) delete raw[k];
    fs.writeFileSync(app.file, JSON.stringify(raw));
    const { vi } = await import("vitest");
    vi.resetModules();
    const dbm = await import("@/lib/db");
    const restock = await import("@/lib/inventory/restock");
    expect(binOf(dbm.readDB(), SKU, WH)).toBeNull();
    expect(restock.restockPlan(dbm.readDB()).length).toBeGreaterThan(0);
    const l = await import("@/lib/inventory/locations");
    l.setBins(WH, { [SKU]: "C-1" });
    expect(dbm.readDB().bins).toEqual([{ sku: SKU, warehouseId: WH, code: "C-1" }]);
  });
});
