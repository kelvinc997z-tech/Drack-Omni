import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { freshApp, oauthStateCookie, type App } from "./helpers";

const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => cache);
const jar = vi.hoisted(() => {
  const store = new Map<string, string>();
  return {
    store,
    api: {
      get: (k: string) => (store.has(k) ? { name: k, value: store.get(k)! } : undefined),
      set: (k: string, v: string) => void store.set(k, v),
      delete: (k: string) => void store.delete(k),
    },
  };
});
vi.mock("next/headers", () => ({ cookies: async () => jar.api, headers: async () => new Headers() }));

/** Live mode with the TikTok app keys only, like production before Shopee registration. */
const TIKTOK_ONLY = { MARKETPLACE_MODE: "live", TIKTOK_APP_KEY: "ttkey", TIKTOK_APP_SECRET: "tt-secret", TIKTOK_SERVICE_ID: "svc-9", TIKTOK_HOST: "https://tiktok.test", SHOPEE_PARTNER_ID: "", SHOPEE_PARTNER_KEY: "" };

const form = (entries: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.append(k, v);
  return f;
};

async function signIn(role: "owner" | "admin" | "gudang") {
  const { encrypt } = await import("@/lib/auth/session");
  jar.store.set("session", await encrypt({ userId: `u_${role}`, email: `${role}@toko.id`, name: role, role }));
}

function mockFetch(handler: (url: URL) => unknown) {
  const urls: URL[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input));
      urls.push(url);
      return Response.json(handler(url));
    }),
  );
  return urls;
}

let app: App;
beforeEach(async () => {
  jar.store.clear();
  cache.revalidatePath.mockReset();
  app = await freshApp(TIKTOK_ONLY);
  await signIn("owner");
});
afterEach(() => vi.unstubAllGlobals());

describe("TikTok Shop vs Tokopedia", () => {
  it("shopChannel reads an explicit Tokopedia marker, otherwise TikTok Shop", async () => {
    const { shopChannel } = await import("@/lib/marketplaces/tiktok");
    expect(shopChannel({ seller_type: "LOCAL", region: "ID" })).toBe("tiktok");
    expect(shopChannel({ platform: "TOKOPEDIA" })).toBe("tokopedia");
    expect(shopChannel({ shop_type: "tokopedia_shop" })).toBe("tokopedia");
    expect(shopChannel({})).toBe("tiktok");
  });

  it("the callback stores each shop with its own channel, whatever the URL path", async () => {
    mockFetch((url) =>
      url.pathname === "/api/v2/token/get"
        ? { code: 0, data: { access_token: "TA", refresh_token: "TR", access_token_expire_in: Math.floor(Date.now() / 1000) + 604800, open_id: "op" } }
        : { code: 0, data: { shops: [{ cipher: "C_TT", name: "Toko TT", seller_type: "LOCAL" }, { cipher: "C_TP", name: "Toko TP", platform: "TOKOPEDIA" }] } },
    );
    jar.store.set("oauth_state", await oauthStateCookie("st8", "u_owner"));
    const { GET } = await import("@/app/api/auth/[channel]/callback/route");
    const res = await GET(new NextRequest("http://localhost/api/auth/tiktok/callback?code=abc&state=st8"), { params: Promise.resolve({ channel: "tiktok" }) });
    expect(res.status).toBe(302);
    const added = app.db().stores.filter((s) => s.externalShopId.startsWith("C_"));
    expect(added.map((s) => [s.name, s.channel])).toEqual([["Toko TT", "tiktok"], ["Toko TP", "tokopedia"]]);
  });

  it("/api/auth/tokopedia starts the same TikTok authorize flow with the TikTok callback", async () => {
    const { GET } = await import("@/app/api/auth/[channel]/route");
    const res = await GET(new NextRequest("http://localhost/api/auth/tokopedia"), { params: Promise.resolve({ channel: "tokopedia" }) });
    expect(res.status).toBe(302);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.origin + loc.pathname).toBe("https://services.tiktokshop.com/open/authorize");
    expect(loc.searchParams.get("service_id")).toBe("svc-9");
    expect(new URL(loc.searchParams.get("state")!).pathname).toBe("/api/auth/tiktok/callback");
  });

  it("owner/admin can switch a live store between TikTok Shop and Tokopedia; Shopee cannot", async () => {
    app.dbm.writeDB((db) => (db.stores.find((s) => s.id === "st_tiktok_1")!.accessToken = "t"));
    const actions = await import("@/app/actions");
    expect(await actions.setStoreChannelAction(null, form({ storeId: "st_tiktok_1", channel: "tokopedia" }))).toMatchObject({ ok: true });
    expect(app.db().stores.find((s) => s.id === "st_tiktok_1")!.channel).toBe("tokopedia");
    expect(await actions.setStoreChannelAction(null, form({ storeId: "st_shopee_1", channel: "tiktok" }))).toMatchObject({ ok: false });
    await signIn("gudang");
    expect(await actions.setStoreChannelAction(null, form({ storeId: "st_tiktok_1", channel: "tiktok" }))).toMatchObject({ ok: false, message: expect.stringMatching(/Akses ditolak/) });
  });
});

describe("live mode without Shopee keys", () => {
  it("the Shopee connect route answers with a clear message instead of crashing", async () => {
    const { GET } = await import("@/app/api/auth/[channel]/route");
    const res = await GET(new NextRequest("http://localhost/api/auth/shopee"), { params: Promise.resolve({ channel: "shopee" }) });
    expect(res.status).toBe(400);
    expect(await res.text()).toMatch(/Kunci Shopee belum diatur \(SHOPEE_PARTNER_ID, SHOPEE_PARTNER_KEY\)/);
  });

  it("the sync skips demo stores and channels without keys, silently", async () => {
    // Shopee store connected through OAuth but no Shopee keys; TikTok store live; Tokopedia store is demo (no token).
    app.dbm.writeDB((db) => {
      db.stores.find((s) => s.id === "st_shopee_1")!.accessToken = "s";
      db.stores.find((s) => s.id === "st_tiktok_1")!.accessToken = "t";
    });
    const logs = app.db().syncLogs.length;
    const urls = mockFetch((u) => ({ code: 0, data: u.pathname.startsWith("/product/") ? { skus: [{ id: "S", inventory: [] }] } : { orders: [] } }));
    await app.erp.pullOrders();
    await app.erp.syncStock(undefined, { force: true });
    expect(urls.every((u) => u.origin === "https://tiktok.test")).toBe(true);
    expect(urls.filter((u) => u.pathname === "/order/202309/orders/search").length).toBe(1);
    const newLogs = app.db().syncLogs.slice(logs);
    expect(newLogs.every((l) => l.ok && l.storeId === "st_tiktok_1")).toBe(true);
    expect(app.erp.syncableStores(app.db()).map((s) => s.id)).toEqual(["st_tiktok_1"]);
  });

  it("Tarik pesanan with no live store says so; arranging shipment of a demo order is refused clearly", async () => {
    const actions = await import("@/app/actions");
    mockFetch(() => ({}));
    expect(await actions.pullOrdersAction(null, form({}))).toMatchObject({ ok: false, message: expect.stringMatching(/Belum ada toko live/) });
    const demo = app.db().orders.find((o) => o.status === "to_process" && o.storeId === "st_shopee_1")!;
    const [r] = await app.erp.processOrders([demo.id]);
    expect(r.error).toMatch(/toko demo/);
    expect(app.db().orders.find((o) => o.id === demo.id)!.status).toBe("to_process");
  });

  it("reset demo data is refused in live mode", async () => {
    const actions = await import("@/app/actions");
    expect(await actions.resetDemoAction()).toMatchObject({ ok: false, message: expect.stringMatching(/mode live/) });
  });
});

describe("Hapus data demo & mulai data asli", () => {
  it("is owner-only and needs the typed confirmation", async () => {
    const actions = await import("@/app/actions");
    const before = JSON.stringify(app.db());
    expect(await actions.wipeDemoDataAction(null, form({ confirm: "ya" }))).toMatchObject({ ok: false, message: expect.stringMatching(/HAPUS DEMO/) });
    await signIn("admin");
    expect(await actions.wipeDemoDataAction(null, form({ confirm: "HAPUS DEMO" }))).toMatchObject({ ok: false, message: expect.stringMatching(/Owner/) });
    expect(JSON.stringify(app.db())).toBe(before);
  });

  it("removes demo stores, orders, listings, seed products and movements; keeps OAuth stores, settings and warehouses", async () => {
    await app.erp.addLiveStore({ channel: "tiktok", accessToken: "A", refreshToken: "R", expiresIn: 604800, shops: [{ externalShopId: "C_REAL", name: "Toko Asli" }] });
    const real = app.db().stores.find((s) => s.externalShopId === "C_REAL")!;
    app.dbm.writeDB((db) => {
      db.listings.push({ id: "ls_real", storeId: real.id, sku: "TAS-TOTE-CNV", externalItemId: "P1", externalModelId: "S1", title: "Asli", price: 1, stock: 0, status: "active", lastSyncedAt: null });
      db.products.push({ sku: "REAL-1", name: "Produk asli", category: "X", cost: 1, price: 2, weightGram: 1, emoji: "", createdAt: new Date().toISOString() });
      db.stock.push({ sku: "REAL-1", warehouseId: "wh_jkt", onHand: 5, reserved: 0 });
      db.settings.stockPushPercent = 80;
    });
    expect(app.erp.hasDemoData(app.db())).toBe(true);
    const actions = await import("@/app/actions");
    const r = await actions.wipeDemoDataAction(null, form({ confirm: "hapus demo" }));
    expect(r).toMatchObject({ ok: true });
    const db = app.db();
    expect(db.stores.map((s) => s.id)).toEqual([real.id]);
    expect(db.listings.map((l) => [l.id, l.sku])).toEqual([["ls_real", null]]);
    expect(db.orders).toEqual([]);
    expect(db.products.map((p) => p.sku)).toEqual(["REAL-1"]);
    expect(db.stock).toEqual([{ sku: "REAL-1", warehouseId: "wh_jkt", onHand: 5, reserved: 0 }]);
    expect(db.movements).toEqual([]);
    expect([db.returns, db.purchaseOrders, db.payouts, db.expenses, db.suppliers]).toEqual([[], [], [], [], []]);
    expect(db.settings.stockPushPercent).toBe(80);
    expect(db.warehouses.length).toBeGreaterThan(0);
    expect(app.erp.hasDemoData(db)).toBe(false);
    // Nothing breaks on empty data.
    expect(await app.erp.runSync()).toMatchObject({ failed: 0 });
  });
});

describe("Hapus data demo keeps the user's own records", () => {
  it("records created by the user for real orders and SKUs survive; references to removed seed SKUs are cleared", async () => {
    await app.erp.addLiveStore({ channel: "tiktok", accessToken: "A", refreshToken: "R", expiresIn: 604800, shops: [{ externalShopId: "C_REAL", name: "Toko Asli" }] });
    const real = app.db().stores.find((s) => s.externalShopId === "C_REAL")!;
    const order = { ...app.db().orders.find((o) => o.storeId === "st_tiktok_1")!, id: "od_real", storeId: real.id, tags: ["tg_vip", "tg_mine"] };
    app.dbm.writeDB((db) => {
      db.orders.push(order);
      db.orderTags!.push({ id: "tg_mine", name: "Punya saya", color: "info" });
      db.returns!.push({ ...db.returns![0], id: "rt_mine", orderId: "od_real" });
      db.suppliers!.push({ id: "sup_mine", name: "Pemasok asli", contact: "", phone: "", email: "", leadTimeDays: 3, skus: ["TAS-TOTE-CNV", "REAL-1"], note: "", createdAt: new Date().toISOString() });
      db.expenses!.push({ id: "ex_mine", date: "2026-11-19", category: "sewa", amount: 1, note: "", storeId: null, createdAt: new Date().toISOString(), createdBy: "owner" });
    });
    const actions = await import("@/app/actions");
    expect(await actions.wipeDemoDataAction(null, form({ confirm: "HAPUS DEMO" }))).toMatchObject({ ok: true });
    const db = app.db();
    expect(db.orders.map((o) => o.id)).toEqual(["od_real"]);
    expect(db.orders[0].items.every((i) => i.sku === null)).toBe(true);
    expect(db.orders[0].tags).toEqual(["tg_mine"]);
    expect(db.orderTags!.map((t) => t.id)).toEqual(["tg_mine"]);
    expect(db.returns!.map((r) => r.id)).toEqual(["rt_mine"]);
    expect(db.suppliers!.map((x) => [x.id, x.skus])).toEqual([["sup_mine", ["REAL-1"]]]);
    expect(db.expenses!.map((e) => e.id)).toEqual(["ex_mine"]);
    expect(db.waves).toEqual([]);
  });

  it("a reconnect keeps a channel the owner switched by hand", async () => {
    await app.erp.addLiveStore({ channel: "tiktok", accessToken: "A", refreshToken: "R", expiresIn: 604800, shops: [{ externalShopId: "C_X", channel: "tiktok" }] });
    const id = app.db().stores.find((s) => s.externalShopId === "C_X")!.id;
    app.erp.setStoreChannel(id, "tokopedia");
    await app.erp.addLiveStore({ channel: "tiktok", accessToken: "B", refreshToken: "R2", expiresIn: 604800, shops: [{ externalShopId: "C_X", channel: "tiktok" }] });
    expect(app.db().stores.filter((s) => s.externalShopId === "C_X").map((s) => [s.id, s.channel])).toEqual([[id, "tokopedia"]]);
  });
});

describe("demo mode", () => {
  it("connect routes stay closed and the sync still simulates every store", async () => {
    app = await freshApp({ MARKETPLACE_MODE: "demo", TIKTOK_APP_KEY: "", TIKTOK_APP_SECRET: "", TIKTOK_SERVICE_ID: "" });
    const { GET } = await import("@/app/api/auth/[channel]/route");
    const res = await GET(new NextRequest("http://localhost/api/auth/tokopedia"), { params: Promise.resolve({ channel: "tokopedia" }) });
    expect(res.status).toBe(400);
    expect(app.erp.syncableStores(app.db()).map((s) => s.id)).toEqual(app.db().stores.filter((s) => s.status === "connected").map((s) => s.id));
  });
});

describe("Cek koneksi API", () => {
  it("TikTok key check interprets the answer to a fake auth code (owner/admin only)", async () => {
    const actions = await import("@/app/actions");
    const urls = mockFetch(() => ({ code: 36004004, message: "auth_code is invalid" }));
    expect(await actions.checkTiktokKeysAction()).toMatchObject({ ok: true, message: expect.stringMatching(/diterima.*36004004/) });
    expect(urls[0].origin + urls[0].pathname).toBe("https://auth.tiktok-shops.com/api/v2/token/get");
    expect(urls[0].searchParams.get("auth_code")).toBe("drack-selfcheck");
    mockFetch(() => ({ code: 36004001, message: "app_key is invalid" }));
    expect(await actions.checkTiktokKeysAction()).toMatchObject({ ok: false, message: expect.stringMatching(/ditolak/) });
    mockFetch(() => ({ code: 1, message: "system busy" }));
    expect(await actions.checkTiktokKeysAction()).toMatchObject({ ok: false, message: expect.stringMatching(/Belum bisa dipastikan/) });
    await signIn("admin");
    mockFetch(() => ({ code: 36004004, message: "auth_code is invalid" }));
    expect(await actions.checkTiktokKeysAction()).toMatchObject({ ok: true });
    await signIn("gudang");
    expect(await actions.checkTiktokKeysAction()).toMatchObject({ ok: false, message: expect.stringMatching(/Akses ditolak/) });
  });

  it("says which TikTok keys are missing instead of calling TikTok", async () => {
    app = await freshApp({ ...TIKTOK_ONLY, TIKTOK_SERVICE_ID: "" });
    const urls = mockFetch(() => ({}));
    const actions = await import("@/app/actions");
    expect(await actions.checkTiktokKeysAction()).toMatchObject({ ok: false, message: expect.stringMatching(/TIKTOK_SERVICE_ID/) });
    expect(urls).toEqual([]);
  });

  it("missingKeys lists names only", async () => {
    const { missingKeys, channelReady } = await import("@/lib/marketplaces");
    expect(missingKeys("shopee")).toEqual(["SHOPEE_PARTNER_ID", "SHOPEE_PARTNER_KEY"]);
    expect(channelReady("tiktok")).toBe(true);
    expect(channelReady("tokopedia")).toBe(true);
  });
});
