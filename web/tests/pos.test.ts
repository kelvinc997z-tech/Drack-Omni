import { beforeEach, describe, expect, it } from "vitest";
import { buildPnl } from "@/lib/finance/pnl";
import { syncPayouts } from "@/lib/finance/settlement";
import { cartTotals } from "@/lib/pos/sale";
import { buildReport } from "@/lib/reports";
import { expectInvariants, freshApp, rowOf, type App } from "./helpers";

let app: App;
let svc: typeof import("@/lib/finance/service");
beforeEach(async () => {
  app = await freshApp();
  svc = await import("@/lib/finance/service");
});

const sale = (lines: { sku: string; qty: number }[], o: Partial<Parameters<typeof svc.posCheckout>[0]> = {}) =>
  svc.posCheckout({ warehouseId: "wh_jkt", lines, discount: 0, payment: "qris", cashReceived: 0, customer: "", ...o }, "Kasir 1");

describe("POS sale", () => {
  it("totals: discount is capped at the gross, change only above the total", () => {
    expect(cartTotals([{ price: 10000, qty: 3 }], 5000, 50000)).toEqual({ gross: 30000, discount: 5000, total: 25000, change: 25000 });
    expect(cartTotals([{ price: 10000, qty: 1 }], 99999, 0)).toMatchObject({ discount: 10000, total: 0 });
  });

  it("deducts stock immediately, logs movements, completes the order and re-syncs listings", async () => {
    const before = rowOf(app.db(), "TAS-TOTE-CNV", "wh_jkt");
    const id = await sale([{ sku: "TAS-TOTE-CNV", qty: 2 }, { sku: "TAS-TOTE-CNV", qty: 1 }], { payment: "cash", cashReceived: 300000, discount: 25000 });
    const db = app.db();
    const o = db.orders.find((x) => x.id === id)!;
    expect(o).toMatchObject({ status: "completed", stockDeducted: true, stockReserved: false, source: "manual", salesChannel: "offline", shippingFee: 0, platformFee: 0 });
    expect(o.items).toEqual([expect.objectContaining({ sku: "TAS-TOTE-CNV", qty: 3, price: 75000 })]);
    expect(o.subtotal).toBe(225000 - 25000);
    expect(o.pos).toMatchObject({ gross: 225000, discount: 25000, cashReceived: 300000, change: 100000, payment: "cash", cashier: "Kasir 1" });
    expect(o.pos!.receiptNo).toMatch(/^POS-\d{6}-\d{3}$/);
    expect(rowOf(db, "TAS-TOTE-CNV", "wh_jkt")).toEqual({ onHand: before.onHand - 3, reserved: before.reserved });
    expect(db.movements.filter((m) => m.note.includes(o.externalOrderId))).toEqual([expect.objectContaining({ sku: "TAS-TOTE-CNV", delta: -3, warehouseId: "wh_jkt" })]);
    expectInvariants(db, app.erp.pushQty, "after POS sale");
  });

  it("expands bundles to their components", async () => {
    const db0 = app.db();
    if (!db0.products.some((p) => p.sku === "BDL-KAO-HTM-NAV")) return;
    const h = rowOf(db0, "KAO-BSC-HTM-L", "wh_jkt").onHand, n = rowOf(db0, "KAO-BSC-NAV-L", "wh_jkt").onHand;
    await sale([{ sku: "BDL-KAO-HTM-NAV", qty: 1 }]);
    expect(rowOf(app.db(), "KAO-BSC-HTM-L", "wh_jkt").onHand).toBe(h - 1);
    expect(rowOf(app.db(), "KAO-BSC-NAV-L", "wh_jkt").onHand).toBe(n - 1);
    expectInvariants(app.db(), app.erp.pushQty, "after bundle POS sale");
  });

  it.each<[string, () => Promise<unknown>, RegExp]>([
    ["more than free stock", () => sale([{ sku: "JAM-ANLG-SLV", qty: 999 }]), /tidak cukup/],
    ["empty cart", () => sale([]), /kosong/],
    ["unknown sku", () => sale([{ sku: "NOPE", qty: 1 }]), /tidak ditemukan/],
    ["zero qty", () => sale([{ sku: "TAS-TOTE-CNV", qty: 0 }]), /tidak valid/],
    ["unknown outlet", () => sale([{ sku: "TAS-TOTE-CNV", qty: 1 }], { warehouseId: "wh_x" }), /outlet/],
    ["bad payment", () => sale([{ sku: "TAS-TOTE-CNV", qty: 1 }], { payment: "kredit" }), /pembayaran/],
    ["cash short", () => sale([{ sku: "TAS-TOTE-CNV", qty: 1 }], { payment: "cash", cashReceived: 1000 }), /kurang/],
    ["discount above total", () => sale([{ sku: "TAS-TOTE-CNV", qty: 1 }], { discount: 1_000_000 }), /Diskon/],
  ])("rejects %s and persists nothing", async (_, fn, msg) => {
    const before = JSON.stringify(app.db());
    await expect(fn()).rejects.toThrow(msg);
    expect(JSON.stringify(app.db())).toBe(before);
  });

  it("never takes stock reserved by marketplace orders", async () => {
    const db = app.db();
    const r = db.stock.find((s) => s.warehouseId === "wh_jkt" && s.reserved > 0)!;
    const free = r.onHand - r.reserved;
    await expect(sale([{ sku: r.sku, qty: free + 1 }])).rejects.toThrow(/tidak cukup/);
    if (free > 0) {
      await sale([{ sku: r.sku, qty: free }]);
      expect(rowOf(app.db(), r.sku, "wh_jkt").onHand).toBe(rowOf(app.db(), r.sku, "wh_jkt").reserved);
    }
    expectInvariants(app.db(), app.erp.pushQty, "after draining free stock");
  });

  it("shows up in reports as POS, in P&L as its own unit, and never gets a marketplace payout", async () => {
    const id = await sale([{ sku: "TAS-TOTE-CNV", qty: 1 }]);
    const db = app.db();
    const from = new Date(Date.now() - 3600_000), to = new Date(Date.now() + 3600_000);
    const rep = buildReport(db, from, to);
    expect(rep.pos.orders).toBeGreaterThanOrEqual(1);
    expect(rep.manual.orders + rep.pos.orders + rep.perStore.reduce((a, s) => a + s.orders, 0)).toBe(rep.total.orders);
    expect(buildPnl(db, from, to).perUnit.find((u) => u.id === "pos")!.revenue).toBeGreaterThanOrEqual(75000);
    app.dbm.writeDB((d) => syncPayouts(d));
    expect(app.db().payouts!.some((p) => p.orderId === id)).toBe(false);
  });
});
