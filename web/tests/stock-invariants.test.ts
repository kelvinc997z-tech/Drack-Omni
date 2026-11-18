import { afterEach, describe, expect, it, vi } from "vitest";
import type { OrderStatus } from "@/lib/types";
import { expectInvariants, freshApp, rng, type App } from "./helpers";

afterEach(() => {
  vi.useRealTimers();
});

const STATUSES: OrderStatus[] = ["unpaid", "to_process", "ready_to_ship", "shipped", "completed", "cancelled"];

async function randomWalk(app: App, seed: number, steps: number) {
  const r = rng(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const db = app.db;
  // Stock-holding SKUs only: bundles have no rows and refuse direct adjustments.
  const skus = db().products.filter((p) => !p.bundle?.length).map((p) => p.sku);
  const whs = db().warehouses.map((w) => w.id);
  let t = Date.parse("2026-11-13T03:00:00Z");
  const trace: string[] = [];

  for (let step = 0; step < steps; step++) {
    // Deterministic clock: demo order simulation and ids derive from Date.now().
    t += 1000 + Math.floor(r() * 60000);
    vi.setSystemTime(t);
    const open = db().orders.filter((o) => o.status !== "completed" && o.status !== "cancelled");
    const someIds = () => (open.length ? Array.from({ length: 1 + Math.floor(r() * 3) }, () => pick(open).id) : []);
    const op = Math.floor(r() * 9);
    switch (op) {
      case 0: {
        const storeId = r() < 0.5 ? undefined : pick(db().stores).id;
        trace.push(`pull ${storeId ?? "all"}`);
        await app.erp.pullOrders(storeId);
        break;
      }
      case 1: {
        const ids = db().orders.filter((o) => o.status === "to_process").slice(0, 3).map((o) => o.id);
        trace.push(`process ${ids}`);
        await app.erp.processOrders(ids);
        break;
      }
      case 2:
      case 3: {
        const ids = someIds();
        const status = pick(op === 2 ? (["shipped", "completed", "cancelled"] as OrderStatus[]) : STATUSES);
        trace.push(`status ${ids} -> ${status}`);
        await app.erp.changeOrderStatus(ids, status);
        break;
      }
      case 4: {
        const input = { sku: pick(skus), warehouseId: pick(whs), mode: pick(["in", "out", "set"] as const), qty: Math.floor(r() * 30), note: "" };
        trace.push(`adjust ${JSON.stringify(input)}`);
        const row = db().stock.find((s) => s.sku === input.sku && s.warehouseId === input.warehouseId)!;
        const next = input.mode === "in" ? row.onHand + input.qty : input.mode === "out" ? row.onHand - input.qty : input.qty;
        if (next < row.reserved) await expect(app.erp.adjustStock(input)).rejects.toThrow();
        else await app.erp.adjustStock(input);
        break;
      }
      case 5: {
        const [from, to] = r() < 0.5 ? whs : [...whs].reverse();
        const input = { sku: pick(skus), from, to, qty: 1 + Math.floor(r() * 15) };
        trace.push(`transfer ${JSON.stringify(input)}`);
        const row = db().stock.find((s) => s.sku === input.sku && s.warehouseId === from)!;
        if (row.onHand - row.reserved < input.qty) await expect(app.erp.transferStock(input)).rejects.toThrow();
        else await app.erp.transferStock(input);
        break;
      }
      case 6: {
        if (!open.length) break;
        const id = pick(open).id;
        const wh = pick(whs);
        trace.push(`warehouse ${id} -> ${wh}`);
        try {
          app.erp.setOrderWarehouse(id, wh);
        } catch (e) {
          expect((e as Error).message).toMatch(/tidak cukup/);
        }
        break;
      }
      case 7: {
        const pct = pick([100, 100, 80, 50, 33]);
        trace.push(`percent ${pct}`);
        await app.erp.updateSettings({ stockPushPercent: pct });
        break;
      }
      case 8: {
        const store = pick(db().stores);
        const on = r() < 0.6;
        trace.push(`autosync ${store.id} ${on}`);
        await app.erp.setAutoSync(store.id, on);
        break;
      }
    }
    expectInvariants(db(), app.erp.pushQty, `[seed ${seed} step ${step}: ${trace.at(-1)}]`);
  }
  return trace;
}

describe("stock invariants (property-style)", () => {
  it("hold for the seed data", async () => {
    const app = await freshApp();
    expectInvariants(app.db(), app.erp.pushQty, "seed");
  });

  it.each([1, 2, 3, 42, 1337, 20261113])("hold after a random sequence of operations (seed %i)", async (seed) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const app = await freshApp();
    const trace = await randomWalk(app, seed, 150);
    expect(trace.length).toBeGreaterThan(100);
    // Persisted file reflects the in-memory state.
    const fs = await import("node:fs");
    expect(JSON.parse(fs.readFileSync(app.file, "utf8"))).toEqual(JSON.parse(JSON.stringify(app.db())));
  });

  it("a demo pull never sells more than is available", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const app = await freshApp();
    // Leave a single unit of one SKU and nothing else.
    for (const s of app.db().stock) {
      await app.erp.adjustStock({ sku: s.sku, warehouseId: s.warehouseId, mode: "set", qty: s.reserved + (s.sku === "JAM-ANLG-SLV" && s.warehouseId === "wh_jkt" ? 1 : 0), note: "" });
    }
    for (let i = 0; i < 30; i++) {
      vi.setSystemTime(Date.parse("2026-11-13T03:00:00Z") + i * 7919);
      await app.erp.pullOrders();
      expectInvariants(app.db(), app.erp.pushQty, `pull ${i}`);
    }
  });
});
