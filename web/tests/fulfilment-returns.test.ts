import { beforeEach, describe, expect, it } from "vitest";
import { addOrder, expectInvariants, freshApp, orderOf, rowOf, type App } from "./helpers";

const SKU = "KAO-BSC-HTM-L";
const SKU2 = "TAS-TOTE-CNV";
const WH = "wh_sby";

let app: App;
let returns: typeof import("@/lib/fulfilment/returns");
beforeEach(async () => {
  app = await freshApp();
  returns = await import("@/lib/fulfilment/returns");
});

async function shippedOrder() {
  const id = addOrder(app, [{ sku: SKU, qty: 3 }, { sku: SKU2, qty: 2 }], { warehouseId: WH });
  await app.erp.changeOrderStatus([id], "to_process");
  await app.erp.processOrders([id]);
  await app.erp.changeOrderStatus([id], "shipped");
  return id;
}

describe("returns", () => {
  it("only shipped or completed orders can be returned", async () => {
    const id = addOrder(app, [{ sku: SKU, qty: 1 }]);
    expect(() => returns.createReturn({ orderId: id, lines: [{ index: 0, qty: 1, condition: "sellable" }], reason: "Salah kirim", refundAmount: 0 })).toThrow(/dikirim/);
  });

  it("receipt restocks sellable units into the order warehouse and skips damaged ones", async () => {
    const id = await shippedOrder();
    const before = rowOf(app.db(), SKU, WH), before2 = rowOf(app.db(), SKU2, WH);
    const r = returns.createReturn({
      orderId: id,
      lines: [{ index: 0, qty: 2, condition: "sellable" }, { index: 1, qty: 1, condition: "damaged" }],
      reason: "Ukuran tidak sesuai",
      refundAmount: 25000,
    });
    expect(r.status).toBe("requested");
    expect(r.number).toMatch(/^RT-\d{6}-\d{3}$/);
    // Requesting does not touch stock.
    expect(rowOf(app.db(), SKU, WH)).toEqual(before);

    await returns.receiveReturn(r.id);
    expect(rowOf(app.db(), SKU, WH)).toEqual({ onHand: before.onHand + 2, reserved: before.reserved });
    expect(rowOf(app.db(), SKU2, WH)).toEqual(before2);
    const mv = app.db().movements.filter((m) => m.reason === "return");
    expect(mv.map((m) => [m.sku, m.warehouseId, m.delta])).toEqual([[SKU, WH, 2]]);
    expect(app.db().returns!.find((x) => x.id === r.id)!.status).toBe("received");
    expectInvariants(app.db(), app.erp.pushQty, "after receipt");

    // Receiving twice must not restock twice.
    await expect(returns.receiveReturn(r.id)).rejects.toThrow(/sudah diproses/);
    expect(rowOf(app.db(), SKU, WH).onHand).toBe(before.onHand + 2);

    returns.completeReturn(r.id, 30000);
    const done = app.db().returns!.find((x) => x.id === r.id)!;
    expect(done).toMatchObject({ status: "completed", refundAmount: 30000 });
    expect(orderOf(app.db(), id).status).toBe("shipped");
  });

  it("checker can override the condition on arrival", async () => {
    const id = await shippedOrder();
    const before = rowOf(app.db(), SKU, WH);
    const r = returns.createReturn({ orderId: id, lines: [{ index: 0, qty: 1, condition: "sellable" }], reason: "Lainnya", refundAmount: 0 });
    await returns.receiveReturn(r.id, ["damaged"]);
    expect(rowOf(app.db(), SKU, WH)).toEqual(before);
    expect(app.db().returns!.find((x) => x.id === r.id)!.items[0].condition).toBe("damaged");
  });

  it("cannot return more than was ordered across returns; rejected returns free the quantity", async () => {
    const id = await shippedOrder();
    const a = returns.createReturn({ orderId: id, lines: [{ index: 0, qty: 2, condition: "sellable" }], reason: "x", refundAmount: 0 });
    expect(() => returns.createReturn({ orderId: id, lines: [{ index: 0, qty: 2, condition: "sellable" }], reason: "x", refundAmount: 0 })).toThrow(/melebihi/);
    returns.rejectReturn(a.id, "Tidak ada bukti");
    expect(app.db().returns!.find((x) => x.id === a.id)).toMatchObject({ status: "rejected", refundAmount: 0 });
    await expect(returns.receiveReturn(a.id)).rejects.toThrow(/sudah diproses/);
    const b = returns.createReturn({ orderId: id, lines: [{ index: 0, qty: 3, condition: "sellable" }], reason: "x", refundAmount: 0 });
    expect(b.items[0].qty).toBe(3);
  });

  it("completing requires receipt first and rejects need an open request", async () => {
    const id = await shippedOrder();
    const r = returns.createReturn({ orderId: id, lines: [{ index: 1, qty: 1, condition: "sellable" }], reason: "x", refundAmount: 0 });
    expect(() => returns.completeReturn(r.id)).toThrow(/diterima/);
    await returns.receiveReturn(r.id);
    expect(() => returns.rejectReturn(r.id)).toThrow(/Diajukan/);
  });

  it("older databases without a returns collection still work", async () => {
    app.dbm.writeDB((db) => delete db.returns);
    const id = await shippedOrder();
    const r = returns.createReturn({ orderId: id, lines: [{ index: 0, qty: 1, condition: "sellable" }], reason: "x", refundAmount: 0 });
    expect(app.db().returns).toHaveLength(1);
    expect(r.warehouseId).toBe(WH);
  });
});
