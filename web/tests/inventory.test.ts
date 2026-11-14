import { beforeEach, describe, expect, it } from "vitest";
import { addOrder, expectInvariants, freshApp, orderOf, rowOf, type App } from "./helpers";

const SKU = "HIJ-VOAL-MOCCA";
let app: App;
beforeEach(async () => {
  app = await freshApp();
});

describe("adjustStock", () => {
  it("in / out / set change on-hand and log a movement with the right reason", async () => {
    const start = rowOf(app.db(), SKU, "wh_jkt").onHand;
    await app.erp.adjustStock({ sku: SKU, warehouseId: "wh_jkt", mode: "in", qty: 10, note: "" });
    expect(rowOf(app.db(), SKU, "wh_jkt").onHand).toBe(start + 10);
    await app.erp.adjustStock({ sku: SKU, warehouseId: "wh_jkt", mode: "out", qty: 4, note: "rusak" });
    expect(rowOf(app.db(), SKU, "wh_jkt").onHand).toBe(start + 6);
    await app.erp.adjustStock({ sku: SKU, warehouseId: "wh_jkt", mode: "set", qty: 50, note: "" });
    expect(rowOf(app.db(), SKU, "wh_jkt").onHand).toBe(50);
    const mv = app.db().movements.slice(-3);
    expect(mv.map((m) => [m.reason, m.delta, m.note])).toEqual([
      ["adjust_in", 10, "Penyesuaian manual"],
      ["adjust_out", -4, "rusak"],
      ["opname", 50 - (start + 6), "Stock opname"],
    ]);
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("refuses to drop on-hand below reserved (out and set) and leaves state untouched", async () => {
    const r0 = rowOf(app.db(), SKU, "wh_jkt").reserved;
    await app.erp.adjustStock({ sku: SKU, warehouseId: "wh_jkt", mode: "set", qty: r0 + 5, note: "" });
    const id = addOrder(app, [{ sku: SKU, qty: 3 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    const before = JSON.stringify(app.db());
    await expect(app.erp.adjustStock({ sku: SKU, warehouseId: "wh_jkt", mode: "out", qty: 3, note: "" })).rejects.toThrow(`di bawah stok yang sudah dipesan (${r0 + 3})`);
    await expect(app.erp.adjustStock({ sku: SKU, warehouseId: "wh_jkt", mode: "set", qty: r0 + 2, note: "" })).rejects.toThrow(/dipesan/);
    expect(JSON.stringify(app.db())).toBe(before);
    // Exactly down to reserved is fine.
    await app.erp.adjustStock({ sku: SKU, warehouseId: "wh_jkt", mode: "set", qty: r0 + 3, note: "" });
    expect(rowOf(app.db(), SKU, "wh_jkt")).toEqual({ onHand: r0 + 3, reserved: r0 + 3 });
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("rejects unknown warehouses and SKUs instead of creating phantom stock rows", async () => {
    const rows = app.db().stock.length;
    await expect(app.erp.adjustStock({ sku: SKU, warehouseId: "wh_nope", mode: "in", qty: 1, note: "" })).rejects.toThrow();
    await expect(app.erp.adjustStock({ sku: "NOPE-SKU", warehouseId: "wh_jkt", mode: "in", qty: 1, note: "" })).rejects.toThrow();
    await expect(app.erp.adjustStock({ sku: SKU, warehouseId: "wh_jkt", mode: "in", qty: -1, note: "" })).rejects.toThrow();
    expect(app.db().stock.length).toBe(rows);
  });
});

describe("transferStock", () => {
  it("moves on-hand between warehouses and keeps total available unchanged", async () => {
    const a = rowOf(app.db(), SKU, "wh_jkt").onHand;
    const b = rowOf(app.db(), SKU, "wh_sby").onHand;
    const avail = app.erp.stockOf(app.db(), SKU).available;
    await app.erp.transferStock({ sku: SKU, from: "wh_jkt", to: "wh_sby", qty: 5 });
    expect(rowOf(app.db(), SKU, "wh_jkt").onHand).toBe(a - 5);
    expect(rowOf(app.db(), SKU, "wh_sby").onHand).toBe(b + 5);
    expect(app.erp.stockOf(app.db(), SKU).available).toBe(avail);
    expect(app.db().movements.slice(-2).map((m) => [m.warehouseId, m.delta, m.reason])).toEqual([
      ["wh_jkt", -5, "transfer"],
      ["wh_sby", 5, "transfer"],
    ]);
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("cannot transfer reserved stock", async () => {
    const r0 = rowOf(app.db(), SKU, "wh_jkt").reserved;
    await app.erp.adjustStock({ sku: SKU, warehouseId: "wh_jkt", mode: "set", qty: r0 + 5, note: "" });
    const id = addOrder(app, [{ sku: SKU, qty: 3 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    await expect(app.erp.transferStock({ sku: SKU, from: "wh_jkt", to: "wh_sby", qty: 3 })).rejects.toThrow(/tidak cukup/);
    expect(rowOf(app.db(), SKU, "wh_jkt")).toEqual({ onHand: r0 + 5, reserved: r0 + 3 });
    await app.erp.transferStock({ sku: SKU, from: "wh_jkt", to: "wh_sby", qty: 2 });
    expect(rowOf(app.db(), SKU, "wh_jkt")).toEqual({ onHand: r0 + 3, reserved: r0 + 3 });
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("rejects non-positive quantities and unknown warehouses", async () => {
    const before = JSON.stringify(app.db().stock);
    await expect(app.erp.transferStock({ sku: SKU, from: "wh_jkt", to: "wh_sby", qty: -5 })).rejects.toThrow();
    await expect(app.erp.transferStock({ sku: SKU, from: "wh_jkt", to: "wh_nope", qty: 1 })).rejects.toThrow();
    expect(JSON.stringify(app.db().stock)).toBe(before);
  });
});

describe("setOrderWarehouse", () => {
  it("moves the reservation of a paid order to the new warehouse", async () => {
    const a0 = rowOf(app.db(), SKU, "wh_jkt");
    const b0 = rowOf(app.db(), SKU, "wh_sby");
    await app.erp.adjustStock({ sku: SKU, warehouseId: "wh_sby", mode: "set", qty: b0.reserved + 10, note: "" });
    const id = addOrder(app, [{ sku: SKU, qty: 2 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    app.erp.setOrderWarehouse(id, "wh_sby");
    expect(orderOf(app.db(), id).warehouseId).toBe("wh_sby");
    expect(rowOf(app.db(), SKU, "wh_jkt").reserved).toBe(a0.reserved);
    expect(rowOf(app.db(), SKU, "wh_sby").reserved).toBe(b0.reserved + 2);
    expectInvariants(app.db(), app.erp.pushQty);
    // Shipping now deducts from the new warehouse.
    await app.erp.processOrders([id]);
    await app.erp.changeOrderStatus([id], "shipped");
    expect(rowOf(app.db(), SKU, "wh_sby").onHand).toBe(b0.reserved + 8);
    expect(rowOf(app.db(), SKU, "wh_jkt").onHand).toBe(a0.onHand);
  });

  it("unpaid orders just change warehouse; shipped orders are frozen", async () => {
    const id = addOrder(app, [{ sku: SKU, qty: 2 }]);
    const stock = JSON.stringify(app.db().stock);
    app.erp.setOrderWarehouse(id, "wh_sby");
    expect(orderOf(app.db(), id).warehouseId).toBe("wh_sby");
    expect(JSON.stringify(app.db().stock)).toBe(stock);

    const shipped = addOrder(app, [{ sku: SKU, qty: 1 }]);
    await app.erp.changeOrderStatus([shipped], "to_process");
    await app.erp.processOrders([shipped]);
    await app.erp.changeOrderStatus([shipped], "shipped");
    app.erp.setOrderWarehouse(shipped, "wh_sby");
    expect(orderOf(app.db(), shipped).warehouseId).toBe("wh_jkt");
  });

  it("rejects an unknown warehouse without moving the reservation", async () => {
    const id = addOrder(app, [{ sku: SKU, qty: 2 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    const before = JSON.stringify(app.db().stock);
    expect(() => app.erp.setOrderWarehouse(id, "")).toThrow();
    expect(() => app.erp.setOrderWarehouse(id, "wh_nope")).toThrow();
    expect(orderOf(app.db(), id).warehouseId).toBe("wh_jkt");
    expect(JSON.stringify(app.db().stock)).toBe(before);
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("refuses to move a reservation to a warehouse without enough available stock", async () => {
    await app.erp.adjustStock({ sku: SKU, warehouseId: "wh_sby", mode: "set", qty: rowOf(app.db(), SKU, "wh_sby").reserved + 1, note: "" });
    const id = addOrder(app, [{ sku: SKU, qty: 2 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    expect(() => app.erp.setOrderWarehouse(id, "wh_sby")).toThrow(/tidak cukup/);
    expect(orderOf(app.db(), id).warehouseId).toBe("wh_jkt");
    expectInvariants(app.db(), app.erp.pushQty);
  });
});

describe("upsertProduct", () => {
  const p = { sku: "NEW-SKU-1", name: "Baru", category: "X", cost: 1, price: 2, weightGram: 3, emoji: "x" };
  it("creates zero stock rows for every warehouse and rejects duplicates / missing SKUs", () => {
    app.erp.upsertProduct(p, true);
    expect(app.db().stock.filter((s) => s.sku === p.sku)).toEqual([
      { sku: p.sku, warehouseId: "wh_jkt", onHand: 0, reserved: 0 },
      { sku: p.sku, warehouseId: "wh_sby", onHand: 0, reserved: 0 },
    ]);
    expect(() => app.erp.upsertProduct(p, true)).toThrow(/sudah ada/);
    app.erp.upsertProduct({ ...p, name: "Ganti" }, false);
    expect(app.db().products.find((x) => x.sku === p.sku)!.name).toBe("Ganti");
    expect(() => app.erp.upsertProduct({ ...p, sku: "MISSING" }, false)).toThrow(/tidak ditemukan/);
  });
});
