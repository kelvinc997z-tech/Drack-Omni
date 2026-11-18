import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderStatus } from "@/lib/types";
import { addOrder, expectInvariants, freshApp, orderOf, rng, rowOf, type App } from "./helpers";

const BUNDLE = "BDL-KAO-HTM-NAV";
const A = "KAO-BSC-HTM-L";
const B = "KAO-BSC-NAV-L";
const WH = "wh_jkt";

let app: App;
let catalog: typeof import("@/lib/inventory/catalog");
beforeEach(async () => {
  app = await freshApp();
  catalog = await import("@/lib/inventory/catalog");
});
afterEach(() => vi.useRealTimers());

async function setStock(sku: string, wh: string, qty: number) {
  const r = rowOf(app.db(), sku, wh);
  await app.erp.adjustStock({ sku, warehouseId: wh, mode: "set", qty: Math.max(qty, r.reserved), note: "" });
}

describe("bundle availability", () => {
  it("is the min over components of floor(available / qty)", async () => {
    await catalog.createBundle({ sku: "BDL-TEST", name: "Tes", category: "", price: 100000, components: [{ sku: A, qty: 2 }, { sku: B, qty: 3 }] });
    for (const wh of ["wh_jkt", "wh_sby"]) {
      await setStock(A, wh, 0);
      await setStock(B, wh, 0);
    }
    const ra = rowOf(app.db(), A, WH), rb = rowOf(app.db(), B, WH);
    await setStock(A, WH, ra.reserved + 9); // 4 kits of A
    await setStock(B, WH, rb.reserved + 7); // 2 kits of B
    expect(app.erp.stockOf(app.db(), "BDL-TEST").available).toBe(2);
    expect(app.erp.pushQty(app.db(), "BDL-TEST")).toBe(2);
    await app.erp.updateSettings({ stockPushPercent: 50 });
    expect(app.erp.pushQty(app.db(), "BDL-TEST")).toBe(1);
  });

  it("rejects bad compositions and direct stock changes on a bundle", async () => {
    await expect(catalog.createBundle({ sku: "BDL-X", name: "X", category: "", price: 1, components: [] })).rejects.toThrow(/minimal satu/);
    await expect(catalog.createBundle({ sku: "BDL-X", name: "X", category: "", price: 1, components: [{ sku: "NOPE", qty: 1 }] })).rejects.toThrow(/tidak ditemukan/);
    await expect(catalog.createBundle({ sku: "BDL-X", name: "X", category: "", price: 1, components: [{ sku: BUNDLE, qty: 1 }] })).rejects.toThrow(/bundle di dalam bundle/);
    await expect(catalog.createBundle({ sku: "BDL-X", name: "X", category: "", price: 1, components: [{ sku: A, qty: 0 }] })).rejects.toThrow(/tidak valid/);
    await expect(app.erp.adjustStock({ sku: BUNDLE, warehouseId: WH, mode: "in", qty: 1, note: "" })).rejects.toThrow(/bundle/);
    expect(app.db().stock.some((s) => s.sku === BUNDLE)).toBe(false);
  });

  it("listing sync pushes bundle availability when a component changes", async () => {
    const listing = () => app.db().listings.find((l) => l.sku === BUNDLE)!;
    expect(listing().stock).toBe(app.erp.pushQty(app.db(), BUNDLE));
    const r = rowOf(app.db(), A, WH);
    await app.erp.adjustStock({ sku: A, warehouseId: WH, mode: "in", qty: 500, note: "" });
    await app.erp.adjustStock({ sku: B, warehouseId: WH, mode: "set", qty: rowOf(app.db(), B, WH).reserved, note: "" });
    expect(listing().stock).toBe(app.erp.pushQty(app.db(), BUNDLE));
    expect(r.onHand).toBeGreaterThanOrEqual(0);
    expectInvariants(app.db(), app.erp.pushQty);
  });
});

describe("bundle orders reserve and deduct components", () => {
  it("reserve → ship moves component stock by qty × component qty", async () => {
    const a0 = rowOf(app.db(), A, WH), b0 = rowOf(app.db(), B, WH);
    const id = addOrder(app, [{ sku: BUNDLE, qty: 2 }, { sku: A, qty: 1 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    expect(rowOf(app.db(), A, WH)).toEqual({ onHand: a0.onHand, reserved: a0.reserved + 3 });
    expect(rowOf(app.db(), B, WH)).toEqual({ onHand: b0.onHand, reserved: b0.reserved + 2 });
    expect(orderOf(app.db(), id).items[0].components).toEqual([{ sku: A, qty: 1 }, { sku: B, qty: 1 }]);
    expectInvariants(app.db(), app.erp.pushQty);

    await app.erp.processOrders([id]);
    await app.erp.changeOrderStatus([id], "shipped");
    expect(rowOf(app.db(), A, WH)).toEqual({ onHand: a0.onHand - 3, reserved: a0.reserved });
    expect(rowOf(app.db(), B, WH)).toEqual({ onHand: b0.onHand - 2, reserved: b0.reserved });
    const mv = app.db().movements.filter((m) => m.note.includes(`EXT-${id}`));
    expect(mv.map((m) => [m.sku, m.delta])).toEqual([[A, -2], [B, -2], [A, -1]]);
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("cancel releases components; editing the bundle later does not break the reservation", async () => {
    const b0 = rowOf(app.db(), B, WH);
    const id = addOrder(app, [{ sku: BUNDLE, qty: 1 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    // Composition changes while the order is reserved: the order keeps its frozen components.
    await catalog.updateBundle(BUNDLE, [{ sku: A, qty: 2 }]);
    expectInvariants(app.db(), app.erp.pushQty);
    await app.erp.changeOrderStatus([id], "cancelled");
    expect(rowOf(app.db(), B, WH)).toEqual(b0);
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("moving a reserved bundle order to another warehouse moves component reservations", async () => {
    for (const s of [A, B]) await app.erp.adjustStock({ sku: s, warehouseId: "wh_sby", mode: "in", qty: 10, note: "" });
    const id = addOrder(app, [{ sku: BUNDLE, qty: 2 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    const sbyA = rowOf(app.db(), A, "wh_sby").reserved;
    app.erp.setOrderWarehouse(id, "wh_sby");
    expect(rowOf(app.db(), A, "wh_sby").reserved).toBe(sbyA + 2);
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it.each([7, 99, 2026])("random bundle/component order walk keeps invariants (seed %i)", async (seed) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const r = rng(seed);
    const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
    await catalog.createBundle({ sku: "BDL-TRIO", name: "Trio", category: "", price: 1, components: [{ sku: A, qty: 1 }, { sku: "TAS-TOTE-CNV", qty: 2 }, { sku: "KOS-ANKLE-3P", qty: 3 }] });
    const skus = [BUNDLE, "BDL-TRIO", A, B, "TAS-TOTE-CNV"];
    const statuses: OrderStatus[] = ["to_process", "ready_to_ship", "shipped", "completed", "cancelled"];
    let t = Date.parse("2026-11-18T03:00:00Z");
    for (let step = 0; step < 120; step++) {
      vi.setSystemTime((t += 5000));
      const op = Math.floor(r() * 6);
      const open = app.db().orders.filter((o) => !["completed", "cancelled"].includes(o.status));
      if (op === 0) addOrder(app, [{ sku: pick(skus), qty: 1 + Math.floor(r() * 2) }, ...(r() < 0.4 ? [{ sku: pick(skus), qty: 1 }] : [])], { warehouseId: pick(["wh_jkt", "wh_sby"]) });
      else if (op === 1) await app.erp.pullOrders();
      else if (op === 2 && open.length) await app.erp.changeOrderStatus([pick(open).id], pick(statuses));
      else if (op === 3 && open.length) {
        try { app.erp.setOrderWarehouse(pick(open).id, pick(["wh_jkt", "wh_sby"])); } catch (e) { expect((e as Error).message).toMatch(/tidak cukup/); }
      } else if (op === 4) await app.erp.adjustStock({ sku: pick([A, B, "TAS-TOTE-CNV", "KOS-ANKLE-3P"]), warehouseId: pick(["wh_jkt", "wh_sby"]), mode: "in", qty: Math.floor(r() * 10), note: "" });
      else if (op === 5) await catalog.updateBundle("BDL-TRIO", r() < 0.5 ? [{ sku: A, qty: 1 }, { sku: B, qty: 1 }] : [{ sku: "TAS-TOTE-CNV", qty: 1 }, { sku: "KOS-ANKLE-3P", qty: 2 }]);
      // Hand-made orders can oversell (marketplace orders are facts), so only check the
      // reservation identity here, plus listing sync; onHand ≥ reserved is covered by demo pulls.
      const db = app.db();
      const expected = new Map<string, number>();
      for (const o of db.orders) if (o.stockReserved) {
        const { physicalLines } = await import("@/lib/inventory/bundles");
        for (const l of physicalLines(db, o.items)) expected.set(`${l.sku}|${o.warehouseId}`, (expected.get(`${l.sku}|${o.warehouseId}`) ?? 0) + l.qty);
      }
      for (const row of db.stock) expect(row.reserved, `step ${step} ${row.sku}|${row.warehouseId}`).toBe(expected.get(`${row.sku}|${row.warehouseId}`) ?? 0);
      for (const l of db.listings) {
        const st = db.stores.find((s) => s.id === l.storeId);
        if (l.sku && l.status === "active" && st?.autoSync) expect(l.stock, `step ${step} listing ${l.sku}`).toBe(app.erp.pushQty(db, l.sku));
      }
    }
  });
});
