import { afterEach, describe, expect, it, vi } from "vitest";
import type { OrderStatus } from "@/lib/types";
import { expectInvariants, freshApp, rng } from "./helpers";

// Property-style walk over every flow that touches stock: marketplace orders, bundles,
// manual orders, POS, returns, packing, purchasing receipts, stocktake, warehouse moves.
// Business-rule refusals (not enough stock, wrong status, ...) are fine; the invariants
// (reserved == open reservations, onHand >= reserved >= 0, listing stock == pushQty) must
// hold after every step whether the operation succeeded or not.

afterEach(() => {
  vi.useRealTimers();
});

async function load() {
  const app = await freshApp();
  return {
    app,
    orders: await import("@/lib/fulfilment/orders"),
    returns: await import("@/lib/fulfilment/returns"),
    packing: await import("@/lib/fulfilment/packing-server"),
    packLib: await import("@/lib/fulfilment/packing"),
    svc: await import("@/lib/finance/service"),
    po: await import("@/lib/inventory/purchasing"),
    so: await import("@/lib/inventory/stocktake"),
    catalog: await import("@/lib/inventory/catalog"),
  };
}

type Mods = Awaited<ReturnType<typeof load>>;

/** Expected refusals carry a user-facing (Indonesian) message; anything else is a bug. */
async function attempt(fn: () => unknown) {
  try {
    await fn();
    return true;
  } catch (e) {
    const msg = (e as Error).message;
    expect(msg, "unexpected error type").not.toMatch(/Cannot read|undefined|is not a function|NaN/);
    return false;
  }
}

async function walk(m: Mods, seed: number, steps: number) {
  const { app } = m;
  const r = rng(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const db = app.db;
  const physical = () => db().products.filter((p) => !p.bundle?.length).map((p) => p.sku);
  const bundles = () => db().products.filter((p) => p.bundle?.length).map((p) => p.sku);
  const anySku = () => (r() < 0.35 && bundles().length ? pick(bundles()) : pick(physical()));
  const whs = db().warehouses.map((w) => w.id);
  let t = Date.parse("2026-11-13T03:00:00Z");
  const trace: string[] = [];

  for (let step = 0; step < steps; step++) {
    t += 1000 + Math.floor(r() * 60000);
    vi.setSystemTime(t);
    const open = db().orders.filter((o) => o.status !== "completed" && o.status !== "cancelled");
    const op = Math.floor(r() * 14);
    switch (op) {
      case 0:
        trace.push("pull");
        await app.erp.pullOrders();
        break;
      case 1: {
        const ids = db().orders.filter((o) => o.status === "to_process").slice(0, 3).map((o) => o.id);
        trace.push(`process ${ids}`);
        await app.erp.processOrders(ids);
        break;
      }
      case 2: {
        const ids = open.length ? [pick(open).id] : [];
        const status = pick(["shipped", "completed", "cancelled", "to_process"] as OrderStatus[]);
        trace.push(`status ${ids} -> ${status}`);
        await app.erp.changeOrderStatus(ids, status);
        break;
      }
      case 3: {
        const items = [{ sku: anySku(), qty: 1 + Math.floor(r() * 3), price: 50000 }];
        if (r() < 0.4) items.push({ sku: anySku(), qty: 1, price: 20000 });
        const paymentStatus = pick(["paid", "unpaid", "cod"] as const);
        trace.push(`manual ${JSON.stringify(items)} ${paymentStatus}`);
        await attempt(() => m.orders.createManualOrder({ buyerName: "Uji", buyerPhone: "", buyerAddress: "", buyerCity: "", salesChannel: "whatsapp", warehouseId: pick(whs), courier: "", shippingFee: 0, paymentStatus, items }));
        break;
      }
      case 4: {
        const unpaid = db().orders.filter((o) => o.source === "manual" && o.status === "unpaid");
        if (!unpaid.length) break;
        const id = pick(unpaid).id;
        trace.push(`mark paid ${id}`);
        await attempt(() => m.orders.markManualPaid(id));
        break;
      }
      case 5: {
        const lines = [{ sku: anySku(), qty: 1 + Math.floor(r() * 4) }];
        trace.push(`pos ${JSON.stringify(lines)}`);
        await attempt(() => m.svc.posCheckout({ warehouseId: pick(whs), lines, discount: 0, payment: "qris", cashReceived: 0, customer: "" }, "Kasir"));
        break;
      }
      case 6: {
        const shipped = db().orders.filter((o) => o.status === "shipped" || o.status === "completed");
        if (!shipped.length) break;
        const o = pick(shipped);
        const lines = o.items.map((it, index) => ({ index, qty: Math.floor(r() * (it.qty + 2)), condition: pick(["sellable", "damaged"] as const) }));
        trace.push(`return ${o.id} ${JSON.stringify(lines)}`);
        const ok = await attempt(() => m.returns.createReturn({ orderId: o.id, lines, reason: "Uji", refundAmount: 0 }));
        if (ok) {
          // Never more than was shipped per line, across all returns of the order.
          const done = m.returns.returnedQty(db(), o.id);
          o.items.forEach((it, i) => expect(done.get(i) ?? 0).toBeLessThanOrEqual(it.qty));
        }
        break;
      }
      case 7: {
        const req = (db().returns ?? []).filter((x) => x.status === "requested");
        if (!req.length) break;
        const id = pick(req).id;
        trace.push(`receive return ${id}`);
        await m.returns.receiveReturn(id);
        break;
      }
      case 8: {
        const packable = db().orders.filter((o) => m.packLib.PACKABLE.includes(o.status) && o.items.every((i) => i.sku));
        if (!packable.length) break;
        const o = pick(packable);
        const counts = Object.fromEntries(m.packLib.packLines(o, db().products).map((l) => [l.key, l.qty]));
        // Sometimes the order is cancelled between the scan and the confirm.
        if (r() < 0.3) await app.erp.changeOrderStatus([o.id], "cancelled");
        trace.push(`pack ${o.id}`);
        await attempt(() => m.packing.completePacking(o.id, counts));
        break;
      }
      case 9: {
        const supplier = pick(db().suppliers ?? []);
        const sku = pick(physical());
        trace.push(`po ${supplier.id} ${sku}`);
        const p = m.po.createPurchaseOrder({ supplierId: supplier.id, warehouseId: pick(whs), lines: [{ sku, qty: 1 + Math.floor(r() * 20), unitCost: 10000 + Math.floor(r() * 50000) }] });
        m.po.placePurchaseOrder(p.id);
        const qty = 1 + Math.floor(r() * 25);
        await attempt(() => m.po.receivePurchaseOrder(p.id, { warehouseId: pick(whs), lines: [{ sku, qty }] }));
        break;
      }
      case 10: {
        const wh = pick(whs);
        const skus = [pick(physical()), pick(physical())];
        trace.push(`stocktake ${wh} ${skus}`);
        const st = m.so.createStocktake({ warehouseId: wh, skus });
        const counts: Record<string, number> = {};
        for (const l of st.lines) counts[l.sku] = Math.floor(r() * 60);
        m.so.saveCounts(st.id, counts);
        // Stock may move between counting and posting.
        if (r() < 0.5) await app.erp.pullOrders();
        await attempt(() => m.so.postStocktake(st.id));
        break;
      }
      case 11: {
        if (!open.length) break;
        const id = pick(open).id;
        trace.push(`warehouse ${id}`);
        await attempt(() => app.erp.setOrderWarehouse(id, pick(whs)));
        break;
      }
      case 12: {
        const b = bundles();
        if (!b.length) break;
        const sku = pick(b);
        const comps = [{ sku: pick(physical()), qty: 1 + Math.floor(r() * 2) }];
        trace.push(`bundle ${sku} -> ${JSON.stringify(comps)}`);
        await attempt(() => m.catalog.updateBundle(sku, comps));
        break;
      }
      case 13: {
        const input = { sku: pick(physical()), warehouseId: pick(whs), mode: pick(["in", "out", "set"] as const), qty: Math.floor(r() * 30), note: "" };
        trace.push(`adjust ${JSON.stringify(input)}`);
        await attempt(() => app.erp.adjustStock(input));
        break;
      }
    }
    const d = db();
    expectInvariants(d, app.erp.pushQty, `[seed ${seed} step ${step}: ${trace.at(-1)}]`);
    // Bundle SKUs never hold stock rows of their own.
    for (const s of d.stock) expect(d.products.find((p) => p.sku === s.sku)?.bundle?.length ?? 0, `bundle stock row ${s.sku}`).toBe(0);
  }
  return trace;
}

describe("stock invariants across every stock flow", () => {
  it.each([7, 99, 2024, 31337])("hold after a random mix of flows (seed %i)", async (seed) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const m = await load();
    const trace = await walk(m, seed, 150);
    expect(trace.length).toBeGreaterThan(80);
  });
});
