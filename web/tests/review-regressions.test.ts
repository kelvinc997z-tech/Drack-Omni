import fs from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { addOrder, expectInvariants, freshApp, orderOf, rowOf, type App } from "./helpers";

// Regression tests for bugs found in the logic/security review.

const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => cache);

const req = vi.hoisted(() => {
  const store = new Map<string, string>();
  const hdrs = new Map<string, string>();
  return {
    store,
    hdrs,
    cookies: { get: (k: string) => (store.has(k) ? { name: k, value: store.get(k)! } : undefined), set: (k: string, v: string) => void store.set(k, v), delete: (k: string) => void store.delete(k) },
  };
});
vi.mock("next/headers", () => ({ cookies: async () => req.cookies, headers: async () => new Headers([...req.hdrs]) }));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), connection: async () => {} }));

const BUNDLE = "BDL-KAO-HTM-NAV";
const A = "KAO-BSC-HTM-L", B = "KAO-BSC-NAV-L";

async function signIn(role: "owner" | "admin" | "gudang" | "cs") {
  const { encrypt } = await import("@/lib/auth/session");
  req.store.set("session", await encrypt({ userId: `u_${role}`, email: `${role}@toko.id`, name: role, role }));
}

let app: App;
beforeEach(async () => {
  cache.revalidatePath.mockReset();
  req.store.clear();
  req.hdrs.clear();
  app = await freshApp();
});

describe("manual orders with bundles", () => {
  it("a paid manual order of a bundle reserves its components (was refused: bundle has no stock row)", async () => {
    const orders = await import("@/lib/fulfilment/orders");
    const before = [rowOf(app.db(), A, "wh_jkt"), rowOf(app.db(), B, "wh_jkt")];
    const o = await orders.createManualOrder({ buyerName: "Uji", buyerPhone: "", buyerAddress: "", buyerCity: "", salesChannel: "whatsapp", warehouseId: "wh_jkt", courier: "", shippingFee: 0, paymentStatus: "paid", items: [{ sku: BUNDLE, qty: 2, price: 100000 }] });
    const db = app.db();
    expect(orderOf(db, o.id)).toMatchObject({ status: "to_process", stockReserved: true });
    expect(rowOf(db, A, "wh_jkt").reserved).toBe(before[0].reserved + 2);
    expect(rowOf(db, B, "wh_jkt").reserved).toBe(before[1].reserved + 2);
    expect(db.stock.some((s) => s.sku === BUNDLE)).toBe(false);
    expectInvariants(db, app.erp.pushQty, "manual bundle");
  });

  it("markManualPaid checks bundle components and reserves in the same write", async () => {
    const orders = await import("@/lib/fulfilment/orders");
    const o = await orders.createManualOrder({ buyerName: "Uji", buyerPhone: "", buyerAddress: "", buyerCity: "", salesChannel: "whatsapp", warehouseId: "wh_jkt", courier: "", shippingFee: 0, paymentStatus: "unpaid", items: [{ sku: BUNDLE, qty: 1, price: 100000 }] });
    await orders.markManualPaid(o.id);
    expect(orderOf(app.db(), o.id)).toMatchObject({ status: "to_process", stockReserved: true, paymentStatus: "paid" });
    expectInvariants(app.db(), app.erp.pushQty, "mark paid bundle");
  });

  it("refuses a paid bundle order when a component is short", async () => {
    const orders = await import("@/lib/fulfilment/orders");
    const r = rowOf(app.db(), B, "wh_jkt");
    await app.erp.adjustStock({ sku: B, warehouseId: "wh_jkt", mode: "set", qty: r.reserved, note: "" });
    await expect(orders.createManualOrder({ buyerName: "Uji", buyerPhone: "", buyerAddress: "", buyerCity: "", salesChannel: "whatsapp", warehouseId: "wh_jkt", courier: "", shippingFee: 0, paymentStatus: "paid", items: [{ sku: BUNDLE, qty: 1, price: 1 }] })).rejects.toThrow(new RegExp(B));
  });
});

describe("returns", () => {
  async function shippedBundleOrder() {
    const id = addOrder(app, [{ sku: BUNDLE, qty: 2 }], { warehouseId: "wh_jkt" });
    await app.erp.changeOrderStatus([id], "to_process");
    await app.erp.processOrders([id]);
    await app.erp.changeOrderStatus([id], "shipped");
    return id;
  }

  it("a sellable returned bundle restocks its components, never the bundle SKU", async () => {
    const returns = await import("@/lib/fulfilment/returns");
    const id = await shippedBundleOrder();
    const before = [rowOf(app.db(), A, "wh_jkt").onHand, rowOf(app.db(), B, "wh_jkt").onHand];
    const r = returns.createReturn({ orderId: id, lines: [{ index: 0, qty: 2, condition: "sellable" }], reason: "Salah kirim", refundAmount: 0 });
    await returns.receiveReturn(r.id);
    const db = app.db();
    expect(db.stock.some((s) => s.sku === BUNDLE)).toBe(false);
    expect(rowOf(db, A, "wh_jkt").onHand).toBe(before[0] + 2);
    expect(rowOf(db, B, "wh_jkt").onHand).toBe(before[1] + 2);
    expectInvariants(db, app.erp.pushQty, "bundle return");
  });

  it("the same line listed twice cannot return more than was shipped", async () => {
    const returns = await import("@/lib/fulfilment/returns");
    const id = addOrder(app, [{ sku: "TAS-TOTE-CNV", qty: 1 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    await app.erp.processOrders([id]);
    await app.erp.changeOrderStatus([id], "shipped");
    expect(() => returns.createReturn({ orderId: id, lines: [{ index: 0, qty: 1, condition: "sellable" }, { index: 0, qty: 1, condition: "sellable" }], reason: "x", refundAmount: 0 })).toThrow(/melebihi/);
  });

  it("completeReturn cannot raise the refund above the returned value plus shipping", async () => {
    const returns = await import("@/lib/fulfilment/returns");
    const id = await shippedBundleOrder();
    const r = returns.createReturn({ orderId: id, lines: [{ index: 0, qty: 1, condition: "damaged" }], reason: "Rusak", refundAmount: 0 });
    await returns.receiveReturn(r.id);
    expect(() => returns.completeReturn(r.id, 10_000_000)).toThrow(/melebihi/);
    returns.completeReturn(r.id, 10000 + 9000);
    expect(app.db().returns!.find((x) => x.id === r.id)).toMatchObject({ status: "completed", refundAmount: 19000 });
  });
});

describe("processOrders", () => {
  it("does not revive an order cancelled while the marketplace call was running", async () => {
    app = await freshApp({ MARKETPLACE_MODE: "live", SHOPEE_PARTNER_ID: "1", SHOPEE_PARTNER_KEY: "k", TIKTOK_APP_KEY: "a", TIKTOK_APP_SECRET: "s", TIKTOK_SERVICE_ID: "svc" });
    const { adapters } = await import("@/lib/marketplaces");
    app.dbm.writeDB((db) => db.stores.forEach((s) => (s.accessToken = "tok")));
    const id = addOrder(app, [{ sku: "TAS-TOTE-CNV", qty: 1 }]);
    await app.erp.changeOrderStatus([id], "to_process");
    const spy = vi.spyOn(adapters.shopee, "shipOrder").mockImplementation(async () => {
      await app.erp.changeOrderStatus([id], "cancelled");
      return { trackingNo: "RESI1" };
    });
    await app.erp.processOrders([id]);
    spy.mockRestore();
    expect(orderOf(app.db(), id)).toMatchObject({ status: "cancelled", stockReserved: false });
    expectInvariants(app.db(), app.erp.pushQty, "cancelled during ship");
  });
});

describe("purchasing", () => {
  it("repeated SKUs in one receipt cannot over-receive a PO line", async () => {
    const po = await import("@/lib/inventory/purchasing");
    const p = po.createPurchaseOrder({ supplierId: "sup_aksesori", warehouseId: "wh_jkt", lines: [{ sku: "TAS-TOTE-CNV", qty: 5, unitCost: 1000 }] });
    po.placePurchaseOrder(p.id);
    await expect(po.receivePurchaseOrder(p.id, { warehouseId: "wh_jkt", lines: [{ sku: "TAS-TOTE-CNV", qty: 4 }, { sku: "TAS-TOTE-CNV", qty: 4 }] })).rejects.toThrow(/melebihi/);
    expect(app.db().purchaseOrders!.find((x) => x.id === p.id)!.lines[0].receivedQty).toBe(0);
  });
});

describe("product edits", () => {
  it("a component's new HPP flows into its bundle's HPP", async () => {
    const p = app.db().products.find((x) => x.sku === A)!;
    app.erp.upsertProduct({ sku: A, name: p.name, category: p.category, cost: p.cost + 1000, price: p.price, weightGram: p.weightGram, emoji: p.emoji }, false);
    const db = app.db();
    const cost = (s: string) => db.products.find((x) => x.sku === s)!.cost;
    expect(cost(BUNDLE)).toBe(cost(A) + cost(B));
  });
});

describe("server action inputs", () => {
  it("a blank quantity is refused instead of read as 0 (a blank 'set' would wipe the stock)", async () => {
    await signIn("owner");
    const actions = await import("@/app/actions");
    // A row with nothing reserved, so the old code would really have set it to 0.
    const row = app.db().stock.find((s) => s.reserved === 0 && s.onHand > 0 && !app.db().products.find((p) => p.sku === s.sku)?.bundle)!;
    const before = row.onHand;
    const f = new FormData();
    for (const [k, v] of Object.entries({ sku: row.sku, warehouseId: row.warehouseId, mode: "set", qty: "" })) f.append(k, v);
    expect(await actions.adjustStockAction(null, f)).toMatchObject({ ok: false });
    expect(rowOf(app.db(), row.sku, row.warehouseId).onHand).toBe(before);
  });
});

describe("OAuth routes need stores.manage", () => {
  const LIVE = { MARKETPLACE_MODE: "live", SHOPEE_PARTNER_ID: "1", SHOPEE_PARTNER_KEY: "k", TIKTOK_APP_KEY: "a", TIKTOK_APP_SECRET: "s", TIKTOK_SERVICE_ID: "svc" };
  const ctx = { params: Promise.resolve({ channel: "shopee" }) };

  it.each(["gudang", "cs"] as const)("403 for %s on start and callback", async (role) => {
    await freshApp(LIVE);
    await signIn(role);
    const start = await import("@/app/api/auth/[channel]/route");
    expect((await start.GET(new NextRequest("http://localhost/api/auth/shopee"), ctx)).status).toBe(403);
    req.store.set("oauth_state", "abc");
    const cb = await import("@/app/api/auth/[channel]/callback/route");
    expect((await cb.GET(new NextRequest("http://localhost/api/auth/shopee/callback?state=abc&code=x&shop_id=1"), ctx)).status).toBe(403);
    expect(req.store.get("oauth_state")).toBe("abc");
  });

  it("admin may start the flow", async () => {
    await freshApp(LIVE);
    await signIn("admin");
    const start = await import("@/app/api/auth/[channel]/route");
    expect((await start.GET(new NextRequest("http://localhost/api/auth/shopee"), ctx)).status).toBe(302);
  });
});

describe("getDB enforces the permission of the requested path", () => {
  const redirectOf = async (p: Promise<unknown>) => {
    try {
      await p;
      return null;
    } catch (e) {
      const digest = String((e as { digest?: string }).digest ?? "");
      if (!digest.startsWith("NEXT_REDIRECT")) throw e;
      return digest.split(";")[2];
    }
  };

  it("CS cannot load purchasing or finance data even when the page is rendered without its layout", async () => {
    await signIn("cs");
    const { getDB } = await import("@/lib/data");
    req.hdrs.set("x-drack-path", "/purchasing/po_seed_1");
    expect(await redirectOf(getDB())).toMatch(/^\/akses-ditolak/);
    req.hdrs.set("x-drack-path", "/finance/pnl");
    expect(await redirectOf(getDB())).toMatch(/^\/akses-ditolak/);
    req.hdrs.set("x-drack-path", "/orders");
    expect(await redirectOf(getDB())).toBeNull();
  });

  it("signed-out requests are sent to login", async () => {
    const { getDB } = await import("@/lib/data");
    req.hdrs.set("x-drack-path", "/returns");
    expect(await redirectOf(getDB())).toBe("/login");
  });
});

describe("proxy", () => {
  it.each(["/returns", "/packing", "/purchasing/x", "/stocktake", "/orders"])("redirects signed-out visitors away from %s", async (p) => {
    const { proxy } = await import("@/proxy");
    const res = await proxy(new NextRequest(`http://localhost${p}`));
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/login");
  });

  it.each(["/", "/login", "/kebijakan-privasi", "/syarat-layanan"])("lets signed-out visitors open %s", async (p) => {
    const { proxy } = await import("@/proxy");
    const res = await proxy(new NextRequest(`http://localhost${p}`));
    expect(res.headers.get("location")).toBeNull();
    expect(res.status).toBe(200);
  });

  it("overwrites a client-sent path header", async () => {
    await signIn("owner");
    const { proxy } = await import("@/proxy");
    const res = await proxy(new NextRequest("http://localhost/finance/pnl", { headers: { "x-drack-path": "/dashboard", cookie: `session=${req.store.get("session")}` } }));
    expect(res.headers.get("x-middleware-request-x-drack-path")).toBe("/finance/pnl");
  });
});

describe("JSON store", () => {
  it("never replaces an existing but unreadable data file with the demo seed", async () => {
    fs.writeFileSync(app.file, "{ not json");
    vi.resetModules();
    const dbm = await import("@/lib/db");
    expect(() => dbm.readDB()).toThrow();
    expect(fs.readFileSync(app.file, "utf8")).toBe("{ not json");
  });
});
