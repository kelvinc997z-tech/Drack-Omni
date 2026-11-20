import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, vi } from "vitest";
import { physicalLines } from "@/lib/inventory/bundles";
import type { DB, Order, OrderStatus } from "@/lib/types";

/**
 * Load fresh copies of the lib modules against a brand-new temp data file.
 * Env vars are read at module load (db path, marketplace mode, hosts), so they
 * are stubbed before the dynamic imports.
 */
export async function freshApp(env: Record<string, string> = {}) {
  vi.resetModules();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omnierp-test-"));
  const file = path.join(dir, "db.json");
  vi.stubEnv("ERP_DATA_FILE", file);
  vi.stubEnv("MARKETPLACE_MODE", "demo");
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const dbm = await import("@/lib/db");
  const erp = await import("@/lib/erp");
  dbm.resetDB();
  return { dbm, erp, file, db: () => dbm.readDB() };
}

export type App = Awaited<ReturnType<typeof freshApp>>;

let seq = 0;
/** Insert a hand-crafted order (unpaid, nothing reserved) and return its id. */
export function addOrder(app: App, items: { sku: string | null; qty: number }[], opts: { storeId?: string; warehouseId?: string } = {}) {
  const id = `od_test_${++seq}`;
  app.dbm.writeDB((db) => {
    const order: Order = {
      id,
      storeId: opts.storeId ?? "st_shopee_1",
      externalOrderId: `EXT-${id}`,
      createdAt: new Date().toISOString(),
      buyerName: "Test Buyer",
      buyerCity: "Jakarta",
      items: items.map((i) => ({ listingId: "", sku: i.sku, name: i.sku ?? "unmapped", qty: i.qty, price: 10000 })),
      subtotal: 10000,
      shippingFee: 9000,
      platformFee: 800,
      total: 19000,
      status: "unpaid",
      courier: "JNE Reguler",
      trackingNo: null,
      warehouseId: opts.warehouseId ?? db.settings.defaultWarehouseId,
      stockReserved: false,
      stockDeducted: false,
    };
    db.orders.push(order);
  });
  return id;
}

export const orderOf = (db: DB, id: string) => db.orders.find((o) => o.id === id)!;
export const rowOf = (db: DB, sku: string, wh: string) => {
  const r = db.stock.find((s) => s.sku === sku && s.warehouseId === wh);
  return { onHand: r?.onHand ?? 0, reserved: r?.reserved ?? 0 };
};

export const PAID: OrderStatus[] = ["to_process", "ready_to_ship"];

/** Assert the stock invariants that must hold after any sequence of operations. */
export function expectInvariants(db: DB, pushQty: (db: DB, sku: string) => number, label = "") {
  const expected = new Map<string, number>();
  for (const o of db.orders) {
    if (!o.stockReserved) continue;
    expect(o.stockDeducted, `${label} order ${o.id} reserved and deducted`).toBe(false);
    // Bundles reserve their components (frozen composition on the item, else the current one).
    for (const it of physicalLines(db, o.items)) {
      const k = `${it.sku}|${o.warehouseId}`;
      expected.set(k, (expected.get(k) ?? 0) + it.qty);
    }
  }
  for (const k of expected.keys()) {
    const [sku, wh] = k.split("|");
    expect(db.stock.some((s) => s.sku === sku && s.warehouseId === wh), `${label} missing row ${k}`).toBe(true);
  }
  for (const r of db.stock) {
    const k = `${r.sku}|${r.warehouseId}`;
    expect(r.reserved, `${label} reserved ${k}`).toBe(expected.get(k) ?? 0);
    expect(r.onHand, `${label} onHand>=reserved ${k}`).toBeGreaterThanOrEqual(r.reserved);
    expect(db.warehouses.some((w) => w.id === r.warehouseId), `${label} unknown warehouse ${k}`).toBe(true);
  }
  for (const l of db.listings) {
    if (!l.sku || l.status !== "active") continue;
    const store = db.stores.find((s) => s.id === l.storeId);
    if (!store || store.status !== "connected" || !store.autoSync) continue;
    expect(l.stock, `${label} listing ${l.id} (${l.sku}) stock == pushQty`).toBe(pushQty(db, l.sku));
  }
}

/** Small deterministic PRNG for property-style tests. */
export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A valid signed session cookie value for tests that need a logged-in user. */
export async function testSessionToken() {
  const { encrypt } = await import("@/lib/auth/session");
  return encrypt({ userId: "u_test", email: "test@drack.site", name: "Tester" });
}

/** The signed OAuth state cookie the start route would set for this tenant and user (lib/auth/oauth-state.ts). */
export async function oauthStateCookie(state: string, userId = "u_test", tenantId = "t1") {
  const { signOAuthState } = await import("@/lib/auth/oauth-state");
  return signOAuthState({ state, tenantId, userId, channel: "test" });
}
