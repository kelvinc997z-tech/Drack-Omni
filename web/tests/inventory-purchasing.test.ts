import { beforeEach, describe, expect, it } from "vitest";
import type { DB } from "@/lib/types";
import { addOrder, expectInvariants, freshApp, rowOf, type App } from "./helpers";

const SKU = "HIJ-VOAL-MOCCA";
let app: App;
let po: typeof import("@/lib/inventory/purchasing");
let restock: typeof import("@/lib/inventory/restock");
beforeEach(async () => {
  app = await freshApp();
  po = await import("@/lib/inventory/purchasing");
  restock = await import("@/lib/inventory/restock");
});

const total = (sku: string) => app.db().stock.filter((s) => s.sku === sku).reduce((a, s) => a + s.onHand, 0);
const cost = (sku: string) => app.db().products.find((p) => p.sku === sku)!.cost;

describe("purchase orders", () => {
  it("walks draft → ordered → partial → received, booking stock and weighted-average cost", async () => {
    const sup = po.saveSupplier({ name: "Pemasok Tes", contact: "", phone: "", email: "", leadTimeDays: 5, note: "", skus: [SKU] });
    const order = po.createPurchaseOrder({ supplierId: sup.id, warehouseId: "wh_jkt", lines: [{ sku: SKU, qty: 20, unitCost: 30000 }] });
    expect(order.status).toBe("draft");
    expect(order.number).toMatch(/^PO-\d{4}-\d{4}$/);
    await expect(po.receivePurchaseOrder(order.id, { warehouseId: "wh_jkt", lines: [{ sku: SKU, qty: 1 }] })).rejects.toThrow(/Pesan PO/);
    po.placePurchaseOrder(order.id);
    const placed = app.db().purchaseOrders!.find((p) => p.id === order.id)!;
    expect(placed.status).toBe("ordered");
    expect(Date.parse(placed.expectedAt!) - Date.parse(placed.orderedAt!)).toBe(5 * 86400 * 1000);

    const on0 = total(SKU), c0 = cost(SKU), sby0 = rowOf(app.db(), SKU, "wh_sby").onHand;
    await po.receivePurchaseOrder(order.id, { warehouseId: "wh_sby", note: "kiriman 1", lines: [{ sku: SKU, qty: 8 }] });
    const c1 = Math.round((on0 * c0 + 8 * 30000) / (on0 + 8));
    expect(cost(SKU)).toBe(c1);
    expect(rowOf(app.db(), SKU, "wh_sby").onHand).toBe(sby0 + 8);
    expect(app.db().purchaseOrders!.find((p) => p.id === order.id)!.status).toBe("partial");
    const mv = app.db().movements.at(-1)!;
    expect(mv).toMatchObject({ sku: SKU, warehouseId: "wh_sby", delta: 8, reason: "purchase_in" });

    await expect(po.receivePurchaseOrder(order.id, { warehouseId: "wh_jkt", lines: [{ sku: SKU, qty: 13 }] })).rejects.toThrow(/melebihi sisa/);
    await po.receivePurchaseOrder(order.id, { warehouseId: "wh_jkt", lines: [{ sku: SKU, qty: 12 }] });
    expect(cost(SKU)).toBe(Math.round(((on0 + 8) * c1 + 12 * 30000) / (on0 + 20)));
    expect(total(SKU)).toBe(on0 + 20);
    const done = app.db().purchaseOrders!.find((p) => p.id === order.id)!;
    expect(done.status).toBe("received");
    expect(done.receipts).toHaveLength(2);
    await expect(po.receivePurchaseOrder(order.id, { warehouseId: "wh_jkt", lines: [{ sku: SKU, qty: 1 }] })).rejects.toThrow(/ditutup/);
    // Listings were pushed the new availability.
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("weightedCost treats negative on-hand as zero", () => {
    expect(po.weightedCost(10, 1000, 10, 2000)).toBe(1500);
    expect(po.weightedCost(-5, 1000, 10, 2000)).toBe(2000);
  });

  it("cancels drafts/ordered POs and closes partial ones; bundles cannot be purchased", async () => {
    const sup = app.db().suppliers![0];
    const a = po.createPurchaseOrder({ supplierId: sup.id, warehouseId: "wh_jkt", lines: [{ sku: SKU, qty: 2, unitCost: 1 }] });
    expect(po.cancelPurchaseOrder(a.id)).toBe("cancelled");
    expect(() => po.cancelPurchaseOrder(a.id)).toThrow();
    expect(po.cancelPurchaseOrder("po_seed_2")).toBe("received");
    expect(() => po.createPurchaseOrder({ supplierId: sup.id, warehouseId: "wh_jkt", lines: [{ sku: "BDL-KAO-HTM-NAV", qty: 1, unitCost: 1 }] })).toThrow(/bundle/);
    expect(() => po.placePurchaseOrder(po.createPurchaseOrder({ supplierId: sup.id, warehouseId: "wh_jkt", lines: [] }).id)).toThrow(/minimal satu/);
  });

  it("receiving a component updates the bundle cost", async () => {
    const before = cost("BDL-KAO-HTM-NAV");
    await po.receivePurchaseOrder("po_seed_2", { warehouseId: "wh_jkt", lines: [{ sku: "KAO-BSC-NAV-L", qty: 60 }, { sku: "KAO-BSC-HTM-L", qty: 20 }] });
    expect(cost("BDL-KAO-HTM-NAV")).toBe(cost("KAO-BSC-HTM-L") + cost("KAO-BSC-NAV-L"));
    expect(app.db().purchaseOrders!.find((p) => p.id === "po_seed_2")!.status).toBe("received");
    expect(typeof before).toBe("number");
  });
});

describe("restock suggestions", () => {
  // Isolated DB: one SKU, controlled sales history.
  function scenario(): DB {
    const now = Date.parse("2026-11-18T00:00:00Z");
    const db = structuredClone(app.db());
    db.orders = [];
    db.purchaseOrders = [];
    db.suppliers = [{ id: "s1", name: "S", contact: "", phone: "", email: "", leadTimeDays: 10, skus: [SKU], note: "", createdAt: "" }];
    db.stock = db.stock.map((r) => (r.sku === SKU ? { ...r, onHand: r.warehouseId === "wh_jkt" ? 20 : 0, reserved: 0 } : r));
    const order = (daysAgo: number, sku: string, qty: number, status: DB["orders"][number]["status"] = "completed") =>
      db.orders.push({ id: `o${db.orders.length}`, storeId: "st_shopee_1", externalOrderId: "x", createdAt: new Date(now - daysAgo * 86400000).toISOString(), buyerName: "", buyerCity: "", items: [{ listingId: "", sku, name: "", qty, price: 1 }], subtotal: 0, shippingFee: 0, platformFee: 0, total: 0, status, courier: "", trackingNo: null, warehouseId: "wh_jkt", stockReserved: false, stockDeducted: true });
    order(1, SKU, 30); // counts
    order(29, SKU, 30); // counts
    order(31, SKU, 500); // outside the 30-day window
    order(2, SKU, 100, "cancelled"); // ignored
    order(2, SKU, 100, "unpaid"); // ignored
    return Object.assign(db, { now });
  }

  it("uses 30-day velocity, lead time, safety and cover days", () => {
    const db = scenario();
    const row = restock.restockPlan(db, { now: (db as DB & { now: number }).now }).find((r) => r.sku === SKU)!;
    // 60 sold / 30 days = 2/day; lead 10, safety 3, cover 14.
    expect(row).toMatchObject({ sold: 60, perDay: 2, leadTimeDays: 10, supplierId: "s1", available: 20, incoming: 0, reorderPoint: 26, target: 54, suggestQty: 34, daysLeft: 10 });
  });

  it("counts incoming PO quantities and bundle sales toward components", () => {
    const db = scenario() as DB & { now: number };
    db.purchaseOrders = [{ id: "p", number: "PO", supplierId: "s1", warehouseId: "wh_jkt", status: "partial", createdAt: "", orderedAt: "", expectedAt: "", closedAt: null, note: "", lines: [{ sku: SKU, qty: 10, unitCost: 1, receivedQty: 4 }], receipts: [] }];
    let row = restock.restockPlan(db, { now: db.now }).find((r) => r.sku === SKU)!;
    expect(row).toMatchObject({ incoming: 6, suggestQty: 54 - 26 });
    // Enough in the pipeline: no suggestion.
    db.purchaseOrders[0].lines[0].qty = 100;
    row = restock.restockPlan(db, { now: db.now }).find((r) => r.sku === SKU)!;
    expect(row.suggestQty).toBe(0);

    db.products.push({ sku: "BDL-H2", name: "", category: "", cost: 0, price: 0, weightGram: 0, emoji: "", createdAt: "", bundle: [{ sku: SKU, qty: 2 }] });
    db.orders.push({ ...db.orders[0], id: "ob", items: [{ listingId: "", sku: "BDL-H2", name: "", qty: 3, price: 1 }] });
    expect(restock.restockPlan(db, { now: db.now }).find((r) => r.sku === SKU)!.sold).toBe(66);
    expect(restock.restockPlan(db, { now: db.now }).some((r) => r.sku === "BDL-H2")).toBe(false);
  });

  it("creates one draft PO per supplier from picks", () => {
    const before = app.db().purchaseOrders!.length;
    const made = po.createPosFromSuggestions([
      { sku: SKU, qty: 5, supplierId: "sup_muslim" },
      { sku: "GMS-RAYON-SAGE", qty: 2, supplierId: "sup_muslim" },
      { sku: "TAS-TOTE-CNV", qty: 4, supplierId: "sup_aksesori" },
      { sku: "TOP-BUCKET-HTM", qty: 0, supplierId: "sup_aksesori" },
    ], "wh_jkt");
    expect(made).toHaveLength(2);
    expect(app.db().purchaseOrders!.length).toBe(before + 2);
    expect(made[0].lines.map((l) => [l.sku, l.qty, l.unitCost])).toEqual([[SKU, 5, 17500], ["GMS-RAYON-SAGE", 2, 85000]]); // the supplier's price list, not HPP
    expect(made.every((p) => p.status === "draft")).toBe(true);
    expect(() => po.createPosFromSuggestions([{ sku: SKU, qty: 1, supplierId: "" }], "wh_jkt")).toThrow(/Pilih pemasok/);
  });

  it("works on the seed and never suggests for SKUs without sales", () => {
    addOrder(app, [{ sku: SKU, qty: 1 }]);
    const rows = restock.restockPlan(app.db());
    expect(rows.length).toBe(app.db().products.filter((p) => !p.bundle).length);
    for (const r of rows) if (r.perDay === 0) expect(r.suggestQty).toBe(0);
  });
});
