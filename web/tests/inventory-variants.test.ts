import { beforeEach, describe, expect, it } from "vitest";
import { addOrder, expectInvariants, freshApp, rowOf, type App } from "./helpers";

let app: App;
let catalog: typeof import("@/lib/inventory/catalog");
beforeEach(async () => {
  app = await freshApp();
  catalog = await import("@/lib/inventory/catalog");
});

const base = { name: "Kaos Polo", category: "Fashion Pria", baseSku: "POLO", cost: 40000, price: 89000, weightGram: 200 };

describe("variants", () => {
  it("creates one sellable SKU per option combination, each with its own stock rows", () => {
    const { group, created } = catalog.createVariantGroup({ ...base, options: [{ name: "Warna", values: ["Merah", "Biru"] }, { name: "Ukuran", values: ["M", "L", "XL"] }] });
    expect(created).toBe(6);
    const vs = app.db().products.filter((p) => p.groupId === group.id);
    expect(vs.map((p) => p.sku).sort()).toEqual(["POLO-BIRU-L", "POLO-BIRU-M", "POLO-BIRU-XL", "POLO-MERAH-L", "POLO-MERAH-M", "POLO-MERAH-XL"]);
    expect(vs.find((p) => p.sku === "POLO-MERAH-XL")!.options).toEqual({ Warna: "Merah", Ukuran: "XL" });
    expect(vs.find((p) => p.sku === "POLO-MERAH-XL")!.name).toBe("Kaos Polo - Merah / XL");
    for (const v of vs) for (const w of app.db().warehouses) expect(rowOf(app.db(), v.sku, w.id)).toEqual({ onHand: 0, reserved: 0 });
  });

  it("keeps stock per variant independent, including reservations", async () => {
    catalog.createVariantGroup({ ...base, options: [{ name: "Ukuran", values: ["M", "L"] }] });
    await app.erp.adjustStock({ sku: "POLO-M", warehouseId: "wh_jkt", mode: "in", qty: 10, note: "" });
    await app.erp.adjustStock({ sku: "POLO-L", warehouseId: "wh_jkt", mode: "in", qty: 4, note: "" });
    const id = addOrder(app, [{ sku: "POLO-M", qty: 3 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    expect(app.erp.stockOf(app.db(), "POLO-M")).toEqual({ onHand: 10, reserved: 3, available: 7 });
    expect(app.erp.stockOf(app.db(), "POLO-L")).toEqual({ onHand: 4, reserved: 0, available: 4 });
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("adds missing combinations, removes unused ones and refuses to delete a variant with stock", async () => {
    const { group } = catalog.createVariantGroup({ ...base, options: [{ name: "Ukuran", values: ["M", "L"] }] });
    expect(catalog.updateVariantOptions(group.id, { options: [{ name: "Size", values: ["M", "L", "XL"] }] })).toEqual({ created: 1, removed: 0 });
    expect(app.db().products.find((p) => p.sku === "POLO-XL")!.options).toEqual({ Size: "XL" });
    expect(app.db().products.find((p) => p.sku === "POLO-M")!.options).toEqual({ Size: "M" });
    await app.erp.adjustStock({ sku: "POLO-L", warehouseId: "wh_jkt", mode: "in", qty: 1, note: "" });
    expect(() => catalog.updateVariantOptions(group.id, { options: [{ name: "Size", values: ["M"] }] })).toThrow(/POLO-L/);
    expect(catalog.updateVariantOptions(group.id, { options: [{ name: "Size", values: ["M", "L"] }] })).toEqual({ created: 0, removed: 1 });
    expect(app.db().products.some((p) => p.sku === "POLO-XL")).toBe(false);
    expect(app.db().stock.some((s) => s.sku === "POLO-XL")).toBe(false);
  });

  it("attaches and detaches existing single SKUs; single-SKU products keep working", () => {
    const { group } = catalog.createVariantGroup({ ...base, options: [{ name: "Ukuran", values: ["M", "L", "XXL"] }] });
    expect(() => catalog.attachVariant(group.id, "TAS-TOTE-CNV", { Ukuran: "M" })).toThrow(/sudah punya SKU/);
    catalog.updateVariantOptions(group.id, { options: [{ name: "Ukuran", values: ["M", "L", "XXL", "S"] }] });
    expect(() => catalog.attachVariant(group.id, "TAS-TOTE-CNV", { Ukuran: "Z" })).toThrow(/Pilih nilai/);
    expect(app.db().products.find((p) => p.sku === "TAS-TOTE-CNV")!.groupId).toBeUndefined();
    catalog.detachVariant("POLO-S");
    catalog.attachVariant(group.id, "TAS-TOTE-CNV", { Ukuran: "S" });
    expect(app.db().products.find((p) => p.sku === "TAS-TOTE-CNV")).toMatchObject({ groupId: group.id, options: { Ukuran: "S" } });
    expect(app.db().products.find((p) => p.sku === "POLO-S")!.groupId).toBeUndefined();
  });

  it("validates input", () => {
    expect(() => catalog.createVariantGroup({ ...base, options: [] })).toThrow(/minimal satu opsi/);
    expect(() => catalog.createVariantGroup({ ...base, options: [{ name: "Ukuran", values: [] }] })).toThrow(/belum punya nilai/);
    expect(() => catalog.createVariantGroup({ ...base, baseSku: "x y", options: [{ name: "Ukuran", values: ["M"] }] })).toThrow(/SKU induk/);
    catalog.createVariantGroup({ ...base, options: [{ name: "Ukuran", values: ["M"] }] });
    expect(() => catalog.createVariantGroup({ ...base, options: [{ name: "Ukuran", values: ["M"] }] })).toThrow(/sudah ada/);
  });

  it("seed groups the existing Oxford and basic tee SKUs as variants", () => {
    const db = app.db();
    expect(db.variantGroups?.map((g) => g.id)).toEqual(expect.arrayContaining(["vg_kemeja_oxford", "vg_kaos_basic"]));
    expect(db.products.filter((p) => p.groupId === "vg_kemeja_oxford").map((p) => p.sku).sort()).toEqual(["KMJ-OXF-PTH-L", "KMJ-OXF-PTH-M"]);
  });
});
