import { beforeEach, describe, expect, it } from "vitest";
import { expectInvariants, freshApp, orderOf, rowOf, type App } from "./helpers";

const SKU = "HDY-ZIP-ABU-XL";
const WH = "wh_jkt";

let app: App;
let orders: typeof import("@/lib/fulfilment/orders");
let common: typeof import("@/lib/fulfilment/common");
beforeEach(async () => {
  app = await freshApp();
  orders = await import("@/lib/fulfilment/orders");
  common = await import("@/lib/fulfilment/common");
});

const input = (over: Partial<Parameters<typeof orders.createManualOrder>[0]> = {}) => ({
  buyerName: "Sinta",
  buyerPhone: "0812-1111-2222",
  buyerAddress: "Jl. Mawar 1",
  buyerCity: "Bogor",
  salesChannel: "whatsapp" as const,
  warehouseId: WH,
  courier: "JNE Reguler",
  shippingFee: 12000,
  paymentStatus: "paid" as const,
  items: [{ sku: SKU, qty: 2, price: 180000 }],
  ...over,
});

describe("manual orders", () => {
  it("goes through the full lifecycle with the same stock effects as marketplace orders", async () => {
    const before = rowOf(app.db(), SKU, WH);
    const o = await orders.createManualOrder(input());
    let cur = orderOf(app.db(), o.id);
    expect(cur).toMatchObject({ storeId: common.MANUAL_STORE_ID, source: "manual", status: "to_process", stockReserved: true, platformFee: 0, subtotal: 360000, total: 372000 });
    expect(cur.externalOrderId).toMatch(/^MNL-\d{6}-\d{3}$/);
    expect(rowOf(app.db(), SKU, WH)).toEqual({ onHand: before.onHand, reserved: before.reserved + 2 });
    expectInvariants(app.db(), app.erp.pushQty, "reserved");

    const [r] = await app.erp.processOrders([o.id]);
    expect(r.error).toBeUndefined();
    cur = orderOf(app.db(), o.id);
    expect(cur.status).toBe("ready_to_ship");
    expect(cur.trackingNo).toMatch(/^JNE\d+/);

    await app.erp.changeOrderStatus([o.id], "shipped");
    expect(rowOf(app.db(), SKU, WH)).toEqual({ onHand: before.onHand - 2, reserved: before.reserved });
    await app.erp.changeOrderStatus([o.id], "completed");
    expect(rowOf(app.db(), SKU, WH)).toEqual({ onHand: before.onHand - 2, reserved: before.reserved });
    expect(app.db().movements.filter((m) => m.note === `Pesanan ${cur.externalOrderId}`).map((m) => m.delta)).toEqual([-2]);
    expectInvariants(app.db(), app.erp.pushQty, "completed");
  });

  it("unpaid orders reserve nothing until marked paid; cancelling releases the reservation", async () => {
    const before = rowOf(app.db(), SKU, WH);
    const o = await orders.createManualOrder(input({ paymentStatus: "unpaid" }));
    expect(orderOf(app.db(), o.id)).toMatchObject({ status: "unpaid", stockReserved: false });
    expect(rowOf(app.db(), SKU, WH)).toEqual(before);
    await orders.markManualPaid(o.id);
    expect(orderOf(app.db(), o.id)).toMatchObject({ status: "to_process", paymentStatus: "paid", stockReserved: true });
    await expect(orders.markManualPaid(o.id)).rejects.toThrow();
    await app.erp.changeOrderStatus([o.id], "cancelled");
    expect(rowOf(app.db(), SKU, WH)).toEqual(before);
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("refuses to oversell the chosen warehouse and validates input", async () => {
    const free = rowOf(app.db(), SKU, WH);
    await expect(orders.createManualOrder(input({ items: [{ sku: SKU, qty: free.onHand - free.reserved + 1, price: 1 }] }))).rejects.toThrow(/tinggal/);
    await expect(orders.createManualOrder(input({ items: [{ sku: "NOPE", qty: 1, price: 1 }] }))).rejects.toThrow(/tidak ditemukan/);
    await expect(orders.createManualOrder(input({ buyerName: " " }))).rejects.toThrow(/Nama/);
    await expect(orders.createManualOrder(input({ items: [] }))).rejects.toThrow(/minimal/);
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("shows as channel Manual in analytics and reports", async () => {
    const { channelOf, dailyByChannel, summarize } = await import("@/lib/analytics");
    const { buildReport, ordersCsv } = await import("@/lib/reports");
    const o = await orders.createManualOrder(input());
    const db = app.db();
    expect(channelOf(db, orderOf(db, o.id))).toBe("manual");
    const daily = dailyByChannel(db, 1);
    expect(daily[0].manual).toBeGreaterThanOrEqual(360000);
    const from = new Date(Date.now() - 86400000), to = new Date(Date.now() + 60000);
    const rep = buildReport(db, from, to);
    expect(rep.manual.revenue).toBeGreaterThanOrEqual(360000);
    expect(summarize(db, rep.orders).revenue).toBe(rep.perStore.reduce((a, s) => a + s.revenue, 0) + rep.manual.revenue);
    expect(ordersCsv(db, from, to)).toContain(`Manual · WhatsApp,manual,${orderOf(db, o.id).externalOrderId}`);
  });

  it("notes and tags", async () => {
    const o = await orders.createManualOrder(input({ tags: ["tg_vip", "bogus"], note: "Kirim sore" }));
    expect(orderOf(app.db(), o.id).tags).toEqual(["tg_vip"]);
    orders.addOrderNote(o.id, "Sudah transfer", "Rani");
    const notes = orderOf(app.db(), o.id).notes!;
    expect(notes.map((n) => [n.author, n.text])).toEqual([["Admin", "Kirim sore"], ["Rani", "Sudah transfer"]]);
    orders.deleteOrderNote(o.id, notes[0].id);
    expect(orderOf(app.db(), o.id).notes).toHaveLength(1);
    expect(orders.toggleOrderTag(o.id, "tg_vip")).toBe(false);
    const t = orders.createTag("Grosir", "success");
    expect(() => orders.createTag("grosir", "info")).toThrow(/sudah ada/);
    expect(orders.tagOrders([o.id, "od_1"], t.id)).toBe(2);
    orders.deleteTag(t.id);
    expect(orderOf(app.db(), "od_1").tags ?? []).not.toContain(t.id);
  });
});
