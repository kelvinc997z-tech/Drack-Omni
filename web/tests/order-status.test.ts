import { beforeEach, describe, expect, it } from "vitest";
import { addOrder, expectInvariants, freshApp, orderOf, rowOf, type App } from "./helpers";

const SKU = "KAO-BSC-HTM-L";
const SKU2 = "TAS-TOTE-CNV";
const WH = "wh_jkt";

let app: App;
beforeEach(async () => {
  app = await freshApp();
});

const snap = (sku = SKU, wh = WH) => rowOf(app.db(), sku, wh);

describe("order status transitions and stock effects", () => {
  it("unpaid -> to_process reserves stock in the order warehouse", async () => {
    const before = snap();
    const id = addOrder(app, [{ sku: SKU, qty: 2 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    const o = orderOf(app.db(), id);
    expect(o.status).toBe("to_process");
    expect(o.stockReserved).toBe(true);
    expect(snap()).toEqual({ onHand: before.onHand, reserved: before.reserved + 2 });
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("to_process -> ready_to_ship (processOrders) sets tracking and does not touch stock", async () => {
    const id = addOrder(app, [{ sku: SKU, qty: 1 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    const before = snap();
    const r = await app.erp.processOrders([id]);
    expect(r).toHaveLength(1);
    const o = orderOf(app.db(), id);
    expect(o.status).toBe("ready_to_ship");
    expect(o.trackingNo).toMatch(/^JNE\d+/);
    expect(snap()).toEqual(before);
  });

  it("processOrders ignores orders that are not to_process", async () => {
    const id = addOrder(app, [{ sku: SKU, qty: 1 }]);
    expect(await app.erp.processOrders([id])).toEqual([]);
    expect(orderOf(app.db(), id).status).toBe("unpaid");
  });

  it("ready_to_ship -> shipped deducts on-hand and releases the reservation exactly once", async () => {
    const before = snap();
    const id = addOrder(app, [{ sku: SKU, qty: 3 }, { sku: SKU2, qty: 1 }]);
    const before2 = snap(SKU2);
    await app.erp.changeOrderStatus([id], "to_process");
    await app.erp.processOrders([id]);
    await app.erp.changeOrderStatus([id], "shipped");
    const after = snap();
    expect(after).toEqual({ onHand: before.onHand - 3, reserved: before.reserved });
    expect(snap(SKU2)).toEqual({ onHand: before2.onHand - 1, reserved: before2.reserved });
    const o = orderOf(app.db(), id);
    expect(o).toMatchObject({ status: "shipped", stockReserved: false, stockDeducted: true });
    const mv = app.db().movements.filter((m) => m.note === `Pesanan ${o.externalOrderId}`);
    expect(mv.map((m) => [m.sku, m.delta])).toEqual([[SKU, -3], [SKU2, -1]]);

    // Repeating "shipped" and moving to completed must not deduct again.
    await app.erp.changeOrderStatus([id], "shipped");
    await app.erp.changeOrderStatus([id], "completed");
    expect(orderOf(app.db(), id).status).toBe("completed");
    expect(snap()).toEqual(after);
    expect(app.db().movements.filter((m) => m.note === `Pesanan ${o.externalOrderId}`)).toHaveLength(2);
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it.each(["to_process", "ready_to_ship"] as const)("cancel from %s releases the reservation", async (from) => {
    const before = snap();
    const id = addOrder(app, [{ sku: SKU, qty: 2 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    if (from === "ready_to_ship") await app.erp.processOrders([id]);
    await app.erp.changeOrderStatus([id], "cancelled");
    expect(orderOf(app.db(), id)).toMatchObject({ status: "cancelled", stockReserved: false, stockDeducted: false });
    expect(snap()).toEqual(before);
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("cancel from unpaid changes status without touching stock", async () => {
    const before = snap();
    const id = addOrder(app, [{ sku: SKU, qty: 2 }]);
    await app.erp.changeOrderStatus([id], "cancelled");
    expect(orderOf(app.db(), id).status).toBe("cancelled");
    expect(snap()).toEqual(before);
  });

  it.each([
    ["unpaid", "ready_to_ship"],
    ["unpaid", "shipped"],
    ["unpaid", "completed"],
    ["to_process", "shipped"],
    ["to_process", "completed"],
    ["to_process", "unpaid"],
    ["ready_to_ship", "completed"],
    ["ready_to_ship", "to_process"],
    ["shipped", "cancelled"],
    ["shipped", "to_process"],
    ["completed", "cancelled"],
    ["completed", "shipped"],
    ["cancelled", "to_process"],
    ["cancelled", "shipped"],
  ] as const)("disallowed transition %s -> %s is a no-op", async (from, to) => {
    const id = addOrder(app, [{ sku: SKU, qty: 2 }]);
    const path: Record<string, (() => Promise<unknown>)[]> = {
      unpaid: [],
      to_process: [() => app.erp.changeOrderStatus([id], "to_process")],
      ready_to_ship: [() => app.erp.changeOrderStatus([id], "to_process"), () => app.erp.processOrders([id])],
      shipped: [() => app.erp.changeOrderStatus([id], "to_process"), () => app.erp.processOrders([id]), () => app.erp.changeOrderStatus([id], "shipped")],
      completed: [
        () => app.erp.changeOrderStatus([id], "to_process"),
        () => app.erp.processOrders([id]),
        () => app.erp.changeOrderStatus([id], "shipped"),
        () => app.erp.changeOrderStatus([id], "completed"),
      ],
      cancelled: [() => app.erp.changeOrderStatus([id], "to_process"), () => app.erp.changeOrderStatus([id], "cancelled")],
    };
    for (const step of path[from]) await step();
    expect(orderOf(app.db(), id).status).toBe(from);
    const before = JSON.stringify({ o: orderOf(app.db(), id), s: app.db().stock });
    await app.erp.changeOrderStatus([id], to);
    expect(JSON.stringify({ o: orderOf(app.db(), id), s: app.db().stock })).toBe(before);
  });

  it("orders with unmapped SKUs move through every status without touching stock", async () => {
    const before = JSON.stringify(app.db().stock);
    const id = addOrder(app, [{ sku: null, qty: 4 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    await app.erp.processOrders([id]);
    await app.erp.changeOrderStatus([id], "shipped");
    await app.erp.changeOrderStatus([id], "completed");
    expect(orderOf(app.db(), id).status).toBe("completed");
    expect(JSON.stringify(app.db().stock)).toBe(before);
    const id2 = addOrder(app, [{ sku: null, qty: 1 }]);
    await app.erp.changeOrderStatus([id2], "to_process");
    await app.erp.changeOrderStatus([id2], "cancelled");
    expect(JSON.stringify(app.db().stock)).toBe(before);
  });

  it("mixed mapped/unmapped order only moves the mapped SKU", async () => {
    const before = snap();
    const id = addOrder(app, [{ sku: null, qty: 4 }, { sku: SKU, qty: 1 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    await app.erp.processOrders([id]);
    await app.erp.changeOrderStatus([id], "shipped");
    expect(snap()).toEqual({ onHand: before.onHand - 1, reserved: before.reserved });
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("status changes push the new quantity to auto-sync listings", async () => {
    const id = addOrder(app, [{ sku: SKU, qty: 5 }]);
    const pushed = app.erp.pushQty(app.db(), SKU);
    await app.erp.changeOrderStatus([id], "to_process");
    const listings = app.db().listings.filter((l) => l.sku === SKU);
    expect(listings.length).toBeGreaterThan(0);
    for (const l of listings) expect(l.stock).toBe(pushed - 5);
  });
});
