import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Order, Store } from "@/lib/types";
import { freshApp, type App } from "./helpers";

const NOW = Date.parse("2026-11-13T05:00:00Z");
const S = (ms: number) => Math.floor(ms / 1000);

const ENV = {
  MARKETPLACE_MODE: "live",
  SHOPEE_PARTNER_ID: "2001234",
  SHOPEE_PARTNER_KEY: "shpk-secret",
  SHOPEE_HOST: "https://shopee.test",
  TIKTOK_APP_KEY: "ttkey",
  TIKTOK_APP_SECRET: "tt-secret",
  TIKTOK_HOST: "https://tiktok.test",
  TIKTOK_SERVICE_ID: "svc-1",
};

type Call = { url: URL; init: RequestInit; body: Record<string, unknown> | null };
type Reply = unknown | Response;

/** fetch mock: the handler returns a JSON body, or a Response for status/headers control. */
function mockFetch(handler: (url: URL, init: RequestInit, body: Record<string, unknown> | null) => Reply | Promise<Reply>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = new URL(String(input));
      const body = typeof init.body === "string" ? JSON.parse(init.body) : null;
      calls.push({ url, init, body });
      const r = await handler(url, init, body);
      return r instanceof Response ? r : Response.json(r);
    }),
  );
  return calls;
}
const paths = (calls: Call[]) => calls.map((c) => c.url.pathname);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

/** Only one store connected, so pulls and pushes touch one marketplace. */
function only(app: App, storeId: string, patch: Partial<Store> = {}) {
  app.dbm.writeDB((db) => {
    for (const s of db.stores) s.status = s.id === storeId ? "connected" : "expired";
    Object.assign(db.stores.find((s) => s.id === storeId)!, { accessToken: "tok-abc", refreshToken: "ref-1", ...patch });
  });
}

// ---------------------------------------------------------------------------

describe("HTTP layer: timeout, retry, safe JSON", () => {
  it("retries 429 and 5xx with backoff, then succeeds", async () => {
    await freshApp(ENV);
    let n = 0;
    const calls = mockFetch(() => (++n < 3 ? new Response("busy", { status: n === 1 ? 429 : 503 }) : { response: {} }));
    const { shopee } = await import("@/lib/marketplaces/shopee");
    await shopee.updateStock({ id: "s", channel: "shopee", name: "S", externalShopId: "1", status: "connected", autoSync: true, lastSyncAt: null, accessToken: "t" }, { id: "l", storeId: "s", sku: "X", externalItemId: "5", title: "t", price: 1, stock: 0, status: "active", lastSyncedAt: null }, 3);
    expect(calls).toHaveLength(3);
  });

  it("gives up after 3 retries and marks the error transient", async () => {
    await freshApp(ENV);
    const calls = mockFetch(() => new Response(JSON.stringify({ message: "server down" }), { status: 502 }));
    const { requestJson } = await import("@/lib/marketplaces/http");
    const err = await requestJson("shopee", "https://shopee.test/x").catch((e) => e);
    expect(calls).toHaveLength(4);
    expect(err).toMatchObject({ message: "[shopee] server down", transient: true });
  });

  it("parses a non-JSON body into a MarketplaceError instead of a SyntaxError", async () => {
    await freshApp(ENV);
    mockFetch(() => new Response("<html>gateway</html>", { status: 200 }));
    const { requestJson } = await import("@/lib/marketplaces/http");
    await expect(requestJson("tiktok", "https://tiktok.test/x")).rejects.toThrow("[tiktok] Respons bukan JSON (HTTP 200)");
  });

  it("aborts a hanging request after the timeout; GET retries it, POST does not", async () => {
    await freshApp(ENV);
    const { requestJson, httpConfig } = await import("@/lib/marketplaces/http");
    httpConfig.timeoutMs = 20;
    let n = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn((_: unknown, init: RequestInit) => {
        n++;
        return new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
      }),
    );
    await expect(requestJson("shopee", "https://shopee.test/x", { method: "POST" })).rejects.toMatchObject({ transient: true, message: expect.stringContaining("Tidak ada respons") });
    expect(n).toBe(1);
    n = 0;
    await expect(requestJson("shopee", "https://shopee.test/x")).rejects.toMatchObject({ transient: true });
    expect(n).toBe(4);
  });
});

// ---------------------------------------------------------------------------

const shopeeListingApi = (url: URL) => {
  const p = url.pathname;
  if (p.endsWith("get_item_list")) {
    return url.searchParams.get("offset") === "0"
      ? { response: { item: [{ item_id: 101 }], has_next_page: true, next_offset: 1 } }
      : { response: { item: [{ item_id: 102 }], has_next_page: false, next_offset: 2 } };
  }
  if (p.endsWith("get_item_base_info")) {
    return {
      response: {
        item_list: [
          { item_id: 101, item_name: "Kaos Basic", has_model: true },
          { item_id: 102, item_name: "Tote Canvas", has_model: false, item_sku: "tas-tote-cnv", price_info: [{ current_price: 75000 }], stock_info_v2: { summary_info: { total_available_stock: 4 } } },
        ],
      },
    };
  }
  if (p.endsWith("get_model_list")) {
    return {
      response: {
        tier_variation: [{ option_list: [{ option: "Navy" }, { option: "Hitam" }] }, { option_list: [{ option: "M" }, { option: "L" }] }],
        model: [
          { model_id: 9001, model_sku: "KAO-BSC-NAV-L", tier_index: [0, 1], price_info: [{ current_price: 59000 }], stock_info_v2: { summary_info: { total_available_stock: 7 } } },
          { model_id: 9002, model_sku: "NOT-A-MASTER-SKU", tier_index: [1, 0], price_info: [{ current_price: 59000 }], stock_info_v2: { summary_info: { total_available_stock: 2 } } },
        ],
      },
    };
  }
  return { response: {} };
};

describe("listing import", () => {
  it("Shopee fetchListings pages get_item_list (NORMAL) and turns every model into a listing", async () => {
    await freshApp(ENV);
    const calls = mockFetch(shopeeListingApi);
    const { shopee } = await import("@/lib/marketplaces/shopee");
    const out = await shopee.fetchListings({ id: "s", channel: "shopee", name: "S", externalShopId: "812345601", status: "connected", autoSync: true, lastSyncAt: null, accessToken: "tok-abc" });
    expect(paths(calls)).toEqual(["/api/v2/product/get_item_list", "/api/v2/product/get_item_list", "/api/v2/product/get_item_base_info", "/api/v2/product/get_model_list"]);
    expect(calls[0].url.searchParams.get("item_status")).toBe("NORMAL");
    expect(calls[1].url.searchParams.get("offset")).toBe("1");
    expect(calls[2].url.searchParams.get("item_id_list")).toBe("101,102");
    expect(out).toEqual([
      { externalItemId: "101", externalModelId: "9001", title: "Kaos Basic - Navy, L", sellerSku: "KAO-BSC-NAV-L", price: 59000, stock: 7 },
      { externalItemId: "101", externalModelId: "9002", title: "Kaos Basic - Hitam, M", sellerSku: "NOT-A-MASTER-SKU", price: 59000, stock: 2 },
      { externalItemId: "102", title: "Tote Canvas", sellerSku: "tas-tote-cnv", price: 75000, stock: 4 },
    ]);
  });

  it("TikTok fetchListings searches active products and returns one listing per SKU", async () => {
    await freshApp(ENV);
    const calls = mockFetch((url) => {
      if (url.pathname === "/product/202309/products/search") {
        return url.searchParams.get("page_token")
          ? { code: 0, data: { products: [{ id: "P2", title: "Topi", skus: [{ id: "S3", seller_sku: "X", price: { sale_price: "20000" }, inventory: [{ quantity: 1 }] }] }] } }
          : { code: 0, data: { next_page_token: "n2", products: [{ id: "P1", title: "Kaos", skus: [{ id: "S1", seller_sku: "KAO-BSC-NAV-L", price: { sale_price: "59000" }, inventory: [{ warehouse_id: "w", quantity: 3 }, { quantity: 2 }] }, { id: "S2", price: { tax_exclusive_price: "61000" } }] }] } };
      }
      return { code: 0, data: { skus: [{ id: "S1", sales_attributes: [{ value_name: "Navy" }, { value_name: "L" }] }, { id: "S2", sales_attributes: [{ value_name: "Hitam" }] }] } };
    });
    const { tiktok } = await import("@/lib/marketplaces/tiktok");
    const out = await tiktok.fetchListings({ id: "t", channel: "tiktok", name: "T", externalShopId: "ROW_x", status: "connected", autoSync: true, lastSyncAt: null, accessToken: "tt" });
    expect(calls[0].body).toEqual({ status: "ACTIVATE" });
    expect(paths(calls)).toEqual(["/product/202309/products/search", "/product/202309/products/P1", "/product/202309/products/search"]);
    expect(out).toEqual([
      { externalItemId: "P1", externalModelId: "S1", title: "Kaos - Navy, L", sellerSku: "KAO-BSC-NAV-L", price: 59000, stock: 5 },
      { externalItemId: "P1", externalModelId: "S2", title: "Kaos - Hitam", price: 61000, stock: 0 },
      { externalItemId: "P2", externalModelId: "S3", title: "Topi", sellerSku: "X", price: 20000, stock: 1 },
    ]);
  });

  it("importListings creates one listing per variant, auto-maps seller SKU = master SKU, pushes stock per model, and is idempotent", async () => {
    const app = await freshApp(ENV);
    only(app, "st_shopee_1");
    const before = app.db().listings.filter((l) => l.storeId === "st_shopee_1").length;
    const calls = mockFetch(shopeeListingApi);
    const r = await app.erp.importListings("st_shopee_1");
    expect(r).toMatchObject({ created: 3, updated: 0, mapped: ["KAO-BSC-NAV-L", "TAS-TOTE-CNV"] });
    // The demo-seeded listings are not on the marketplace: deactivated, not deleted.
    expect(r.deactivated).toBe(before);
    const mine = app.db().listings.filter((l) => l.storeId === "st_shopee_1" && l.status === "active");
    expect(mine.map((l) => [l.externalItemId, l.externalModelId, l.sku])).toEqual([
      ["101", "9001", "KAO-BSC-NAV-L"],
      ["101", "9002", null],
      ["102", undefined, "TAS-TOTE-CNV"],
    ]);
    const pushes = calls.filter((c) => c.url.pathname === "/api/v2/product/update_stock").map((c) => c.body);
    expect(pushes).toEqual(
      expect.arrayContaining([
        { item_id: 101, stock_list: [{ model_id: 9001, seller_stock: [{ stock: app.erp.pushQty(app.db(), "KAO-BSC-NAV-L") }] }] },
        { item_id: 102, stock_list: [{ model_id: 0, seller_stock: [{ stock: app.erp.pushQty(app.db(), "TAS-TOTE-CNV") }] }] },
      ]),
    );
    expect(app.db().syncLogs.some((l) => l.kind === "listing" && l.message.startsWith("Impor listing: 3 baru"))).toBe(true);

    // Second import: same listings updated in place, manual mapping kept.
    await app.erp.mapListing(mine[1].id, "KAO-BSC-HTM-L");
    const again = await app.erp.importListings("st_shopee_1");
    expect(again).toMatchObject({ created: 0, updated: 3, deactivated: 0, mapped: [] });
    expect(app.db().listings.find((l) => l.id === mine[1].id)!.sku).toBe("KAO-BSC-HTM-L");
  });

  it("is refused in demo mode, and copyListing keeps its demo behaviour", async () => {
    const app = await freshApp();
    await expect(app.erp.importListings("st_shopee_1")).rejects.toThrow(/MARKETPLACE_MODE=live/);
    const src = app.db().listings.find((l) => l.storeId === "st_shopee_1" && l.sku === "TAS-TOTE-CNV")!;
    app.dbm.writeDB((db) => (db.listings = db.listings.filter((l) => !(l.storeId === "st_tokped_1" && l.sku === src.sku))));
    await app.erp.copyListing(src.id, "st_tokped_1");
    expect(app.db().listings.some((l) => l.storeId === "st_tokped_1" && l.sku === src.sku)).toBe(true);
  });

  it("a failed import is logged and reported", async () => {
    const app = await freshApp(ENV);
    only(app, "st_shopee_1");
    mockFetch(() => ({ error: "error_auth", message: "Invalid access_token" }));
    await expect(app.erp.importListings("st_shopee_1")).rejects.toThrow(/Gagal impor listing.*Invalid access_token/);
    expect(app.db().syncLogs.at(-1)).toMatchObject({ kind: "listing", ok: false });
  });
});

// ---------------------------------------------------------------------------

describe("token refresh", () => {
  const soon = (ms: number) => new Date(NOW + ms).toISOString();

  it("Shopee: refreshes when <30 min left, saves the rotated tokens at once, and refreshes only once for parallel callers", async () => {
    const app = await freshApp(ENV);
    only(app, "st_shopee_1", { tokenExpiresAt: soon(10 * 60_000) });
    const calls = mockFetch((url) => {
      if (url.pathname === "/api/v2/auth/access_token/get") return { access_token: "tok-new", refresh_token: "ref-2", expire_in: 14400 };
      return { response: { order_list: [], more: false } };
    });
    const [a, b] = await Promise.all([app.erp.liveStore("st_shopee_1"), app.erp.liveStore("st_shopee_1")]);
    const refreshes = calls.filter((c) => c.url.pathname === "/api/v2/auth/access_token/get");
    expect(refreshes).toHaveLength(1);
    expect(refreshes[0].body).toEqual({ refresh_token: "ref-1", partner_id: 2001234, shop_id: 812345601 });
    expect(a.accessToken).toBe("tok-new");
    expect(b.accessToken).toBe("tok-new");
    const st = app.db().stores.find((s) => s.id === "st_shopee_1")!;
    expect(st).toMatchObject({ accessToken: "tok-new", refreshToken: "ref-2", tokenExpiresAt: soon(14400_000), status: "connected" });

    // Later calls see the new expiry and do not refresh again; the sync uses the new token.
    await app.erp.pullOrders();
    expect(calls.filter((c) => c.url.pathname === "/api/v2/auth/access_token/get")).toHaveLength(1);
    expect(calls.at(-1)!.url.searchParams.get("access_token")).toBe("tok-new");
  });

  it("does not refresh a token with plenty of time left", async () => {
    const app = await freshApp(ENV);
    only(app, "st_shopee_1", { tokenExpiresAt: soon(3 * 3600_000) });
    const calls = mockFetch(() => ({ response: { order_list: [], more: false } }));
    await app.erp.pullOrders();
    expect(paths(calls)).toEqual(["/api/v2/order/get_order_list"]);
  });

  it("a rejected refresh marks the store expired; it is skipped until reconnected, and reconnecting updates it in place", async () => {
    const app = await freshApp(ENV);
    only(app, "st_shopee_1", { tokenExpiresAt: soon(-60_000) });
    const calls = mockFetch((url) => (url.pathname.endsWith("access_token/get") ? { error: "error_auth", message: "refresh_token expired" } : { response: {} }));
    await app.erp.pullOrders();
    const st = () => app.db().stores.find((s) => s.id === "st_shopee_1")!;
    expect(st()).toMatchObject({ status: "expired", tokenError: "[shopee] refresh_token expired" });
    expect(app.db().syncLogs.some((l) => l.kind === "store" && !l.ok && /sambungkan ulang/.test(l.message))).toBe(true);
    const n = calls.length;
    await app.erp.pullOrders();
    await app.erp.syncStock(undefined, { force: true });
    expect(calls.length).toBe(n);

    // "Sambungkan ulang": the same shop comes back through OAuth.
    const count = app.db().stores.length;
    const ids = await app.erp.addLiveStore({ channel: "shopee", accessToken: "a2", refreshToken: "r2", expiresIn: 14400, shops: [{ externalShopId: "812345601" }] });
    expect(ids).toEqual(["st_shopee_1"]);
    expect(app.db().stores.length).toBe(count);
    expect(st()).toMatchObject({ status: "connected", accessToken: "a2", refreshToken: "r2" });
    expect(st().tokenError).toBeUndefined();
  });

  it("a timeout during refresh keeps a still-valid token and does not expire the store", async () => {
    const app = await freshApp(ENV);
    only(app, "st_shopee_1", { tokenExpiresAt: soon(5 * 60_000) });
    mockFetch((url) => (url.pathname.endsWith("access_token/get") ? new Response("down", { status: 503 }) : { response: {} }));
    const s = await app.erp.liveStore("st_shopee_1");
    expect(s.accessToken).toBe("tok-abc");
    expect(app.db().stores.find((x) => x.id === "st_shopee_1")!.status).toBe("connected");
  });

  it("TikTok: refreshes when <1 day left and updates every store sharing the token", async () => {
    const app = await freshApp(ENV);
    app.dbm.writeDB((db) => {
      db.stores.find((s) => s.id === "st_shopee_1")!.status = "expired";
      for (const s of db.stores.filter((x) => x.channel !== "shopee")) Object.assign(s, { accessToken: "tt-old", refreshToken: "tr-old", tokenExpiresAt: soon(3600_000), authGroup: "tts:seller1" });
    });
    const calls = mockFetch((url) => {
      if (url.pathname === "/api/v2/token/refresh") return { code: 0, data: { access_token: "tt-new", refresh_token: "tr-new", access_token_expire_in: S(NOW) + 7 * 86400 } };
      return { code: 0, data: { orders: [] } };
    });
    await app.erp.pullOrders();
    const refresh = calls.filter((c) => c.url.pathname === "/api/v2/token/refresh");
    expect(refresh).toHaveLength(1);
    expect(refresh[0].url.origin).toBe("https://auth.tiktok-shops.com");
    expect(Object.fromEntries(refresh[0].url.searchParams)).toMatchObject({ app_key: "ttkey", refresh_token: "tr-old", grant_type: "refresh_token" });
    for (const id of ["st_tiktok_1", "st_tokped_1"]) expect(app.db().stores.find((s) => s.id === id)).toMatchObject({ accessToken: "tt-new", refreshToken: "tr-new" });
    const searches = calls.filter((c) => c.url.pathname === "/order/202309/orders/search");
    expect(searches.map((c) => (c.init.headers as Record<string, string>)["x-tts-access-token"])).toEqual(["tt-new", "tt-new"]);
  });
});

// ---------------------------------------------------------------------------

describe("variants in orders and stock", () => {
  function addVariantListings(app: App) {
    app.dbm.writeDB((db) => {
      db.listings.push(
        { id: "ls_v1", storeId: "st_shopee_1", sku: "KAO-BSC-NAV-L", externalItemId: "555", externalModelId: "1", title: "Kaos - Navy L", price: 59000, stock: 0, status: "active", lastSyncedAt: null },
        { id: "ls_v2", storeId: "st_shopee_1", sku: "KAO-BSC-HTM-L", externalItemId: "555", externalModelId: "2", title: "Kaos - Hitam M", price: 59000, stock: 0, status: "active", lastSyncedAt: null },
        { id: "ls_t1", storeId: "st_tiktok_1", sku: "KAO-BSC-NAV-L", externalItemId: "P9", externalModelId: "SK1", title: "Kaos - Navy L", price: 59000, stock: 0, status: "active", lastSyncedAt: null },
        { id: "ls_t2", storeId: "st_tiktok_1", sku: "KAO-BSC-HTM-L", externalItemId: "P9", externalModelId: "SK2", title: "Kaos - Hitam M", price: 59000, stock: 0, status: "active", lastSyncedAt: null },
      );
    });
  }

  it("Shopee: order lines match listings by item_id+model_id and each model gets its own stock", async () => {
    const app = await freshApp(ENV);
    only(app, "st_shopee_1");
    addVariantListings(app);
    const calls = mockFetch((url) => {
      if (url.pathname.endsWith("get_order_list")) return { response: { order_list: [{ order_sn: "SNV" }], more: false } };
      if (url.pathname.endsWith("get_order_detail"))
        return { response: { order_list: [{ order_sn: "SNV", order_status: "READY_TO_SHIP", create_time: S(NOW), total_amount: 1, item_list: [
          { item_id: 555, model_id: 2, item_name: "Kaos", model_name: "Hitam,M", model_quantity_purchased: 1, model_discounted_price: 59000 },
          { item_id: 555, model_id: 1, item_name: "Kaos", model_name: "Navy,L", model_quantity_purchased: 2, model_discounted_price: 59000 },
        ] }] } };
      return { response: {} };
    });
    await app.erp.pullOrders();
    const o = app.db().orders.find((x) => x.externalOrderId === "SNV")!;
    expect(o.items.map((i) => [i.listingId, i.sku, i.qty, i.name])).toEqual([
      ["ls_v2", "KAO-BSC-HTM-L", 1, "Kaos - Hitam,M"],
      ["ls_v1", "KAO-BSC-NAV-L", 2, "Kaos - Navy,L"],
    ]);
    const pushes = calls.filter((c) => c.url.pathname.endsWith("update_stock")).map((c) => c.body as { item_id: number; stock_list: { model_id: number; seller_stock: { stock: number }[] }[] });
    const byModel = Object.fromEntries(pushes.filter((p) => p.item_id === 555).map((p) => [p.stock_list[0].model_id, p.stock_list[0].seller_stock[0].stock]));
    expect(byModel).toEqual({ 1: app.erp.pushQty(app.db(), "KAO-BSC-NAV-L"), 2: app.erp.pushQty(app.db(), "KAO-BSC-HTM-L") });
  });

  it("TikTok: line items group by sku_id and stock updates only the listing's SKU", async () => {
    const app = await freshApp(ENV);
    only(app, "st_tiktok_1");
    addVariantListings(app);
    const calls = mockFetch((url) => {
      if (url.pathname === "/order/202309/orders/search")
        return { code: 0, data: { orders: [{ id: "TT1", status: "AWAITING_SHIPMENT", create_time: S(NOW), payment: { total_amount: "1", shipping_fee: "0", sub_total: "1" }, line_items: [
          { product_id: "P9", sku_id: "SK1", product_name: "Kaos", sku_name: "Navy, L", sale_price: "59000" },
          { product_id: "P9", sku_id: "SK2", product_name: "Kaos", sku_name: "Hitam, M", sale_price: "59000" },
          { product_id: "P9", sku_id: "SK1", product_name: "Kaos", sku_name: "Navy, L", sale_price: "59000" },
        ] }] } };
      if (url.pathname === "/product/202309/products/P9") return { code: 0, data: { skus: [{ id: "SK1", inventory: [{ warehouse_id: "W1" }] }, { id: "SK2", inventory: [{ warehouse_id: "W1" }] }] } };
      return { code: 0, data: {} };
    });
    await app.erp.pullOrders();
    const o = app.db().orders.find((x) => x.externalOrderId === "TT1")!;
    expect(o.items.map((i) => [i.listingId, i.qty])).toEqual([["ls_t1", 2], ["ls_t2", 1]]);
    const updates = calls.filter((c) => c.url.pathname === "/product/202309/products/P9/inventory/update").map((c) => c.body);
    expect(updates).toEqual(
      expect.arrayContaining([
        { skus: [{ id: "SK1", inventory: [{ warehouse_id: "W1", quantity: app.erp.pushQty(app.db(), "KAO-BSC-NAV-L") }] }] },
        { skus: [{ id: "SK2", inventory: [{ warehouse_id: "W1", quantity: app.erp.pushQty(app.db(), "KAO-BSC-HTM-L") }] }] },
      ]),
    );
  });

  it("matchListing falls back to the item-level listing for an order line with a model", async () => {
    const app = await freshApp();
    const l = app.db().listings.find((x) => x.storeId === "st_shopee_1")!;
    expect(app.erp.matchListing(app.db(), "st_shopee_1", { externalItemId: l.externalItemId, externalModelId: "77" })?.id).toBe(l.id);
    expect(app.erp.matchListing(app.db(), "st_shopee_1", { externalItemId: "nope" })).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------

describe("Shopee sync robustness", () => {
  it("walks 15-day windows from lastSyncAt and moves the cursor to the newest update_time received", async () => {
    const app = await freshApp(ENV);
    const last = NOW - 40 * 86400_000;
    only(app, "st_shopee_1", { lastSyncAt: new Date(last).toISOString() });
    const newest = S(NOW) - 3600;
    const calls = mockFetch((url) => {
      if (url.pathname.endsWith("get_order_list")) {
        const from = Number(url.searchParams.get("time_from"));
        return { response: { order_list: from > S(NOW) - 15 * 86400 ? [{ order_sn: "A" }, { order_sn: "B" }] : [{ order_sn: "A" }], more: false } };
      }
      if (url.pathname.endsWith("get_order_detail"))
        return { response: { order_list: [
          { order_sn: "A", order_status: "UNPAID", create_time: newest - 99, update_time: newest - 50, total_amount: 1, item_list: [] },
          { order_sn: "B", order_status: "UNPAID", create_time: newest - 99, update_time: newest, total_amount: 1, item_list: [] },
        ] } };
      return { response: {} };
    });
    await app.erp.pullOrders();
    const windows = calls.filter((c) => c.url.pathname.endsWith("get_order_list")).map((c) => [Number(c.url.searchParams.get("time_from")), Number(c.url.searchParams.get("time_to"))]);
    const start = S(last - 10 * 60_000);
    expect(windows).toEqual([
      [start, start + 15 * 86400],
      [start + 15 * 86400, start + 30 * 86400],
      [start + 30 * 86400, S(NOW)],
    ]);
    expect(calls.find((c) => c.url.pathname.endsWith("get_order_detail"))!.url.searchParams.get("order_sn_list")).toBe("A,B");
    expect(app.db().stores.find((s) => s.id === "st_shopee_1")!.lastSyncAt).toBe(new Date(newest * 1000).toISOString());
  });

  it("IN_CANCEL keeps the order reserved; unknown statuses are logged and never treated as to_process", async () => {
    const app = await freshApp(ENV);
    only(app, "st_shopee_1");
    const listing = app.db().listings.find((l) => l.storeId === "st_shopee_1" && l.sku === "TAS-TOTE-CNV")!;
    let status = "READY_TO_SHIP";
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockFetch((url) => {
      if (url.pathname.endsWith("get_order_list")) return { response: { order_list: [{ order_sn: "C1" }, { order_sn: "C2" }], more: false } };
      if (url.pathname.endsWith("get_order_detail"))
        return { response: { order_list: [
          { order_sn: "C1", order_status: status, create_time: S(NOW), total_amount: 1, item_list: [{ item_id: Number(listing.externalItemId), item_name: "Tote", model_quantity_purchased: 1, model_discounted_price: 1 }] },
          { order_sn: "C2", order_status: "SOMETHING_NEW", create_time: S(NOW), total_amount: 1, item_list: [{ item_id: Number(listing.externalItemId), item_name: "Tote", model_quantity_purchased: 1, model_discounted_price: 1 }] },
        ] } };
      return { response: {} };
    });
    await app.erp.pullOrders();
    const c1 = () => app.db().orders.find((o) => o.externalOrderId === "C1")!;
    const c2 = app.db().orders.find((o) => o.externalOrderId === "C2")!;
    expect(c1()).toMatchObject({ status: "to_process", stockReserved: true });
    expect(c2).toMatchObject({ status: "unpaid", stockReserved: false });
    expect(app.db().syncLogs.filter((l) => l.kind === "orders").at(-1)!.message).toMatch(/status tidak dikenal dibiarkan: SOMETHING_NEW \(1\)/);
    expect(warn).toHaveBeenCalled();

    status = "IN_CANCEL";
    await app.erp.pullOrders();
    expect(c1()).toMatchObject({ status: "to_process", stockReserved: true });
    status = "CANCELLED";
    await app.erp.pullOrders();
    expect(c1()).toMatchObject({ status: "cancelled", stockReserved: false });
  });

  it("retries a missing tracking number on later syncs", async () => {
    const app = await freshApp(ENV);
    only(app, "st_shopee_1");
    const listing = app.db().listings.find((l) => l.storeId === "st_shopee_1" && l.sku)!;
    let tracking = "";
    const calls = mockFetch((url) => {
      if (url.pathname.endsWith("get_order_list")) return { response: { order_list: [{ order_sn: "T1" }], more: false } };
      if (url.pathname.endsWith("get_order_detail"))
        return { response: { order_list: [{ order_sn: "T1", order_status: "PROCESSED", create_time: S(NOW), total_amount: 1, item_list: [{ item_id: Number(listing.externalItemId), item_name: "x", model_quantity_purchased: 1, model_discounted_price: 1 }] }] } };
      if (url.pathname.endsWith("get_tracking_number")) return { response: { tracking_number: tracking } };
      return { response: {} };
    });
    await app.erp.pullOrders();
    const t1 = () => app.db().orders.find((o) => o.externalOrderId === "T1")!;
    expect(t1()).toMatchObject({ status: "ready_to_ship", trackingNo: null });
    tracking = "SPXID123";
    await app.erp.pullOrders();
    expect(t1().trackingNo).toBe("SPXID123");
    const n = calls.filter((c) => c.url.pathname.endsWith("get_tracking_number")).length;
    await app.erp.pullOrders();
    expect(calls.filter((c) => c.url.pathname.endsWith("get_tracking_number")).length).toBe(n);
  });

  it("ship_order is idempotent: an order already arranged on Shopee only fetches the tracking number", async () => {
    await freshApp(ENV);
    const { shopee } = await import("@/lib/marketplaces/shopee");
    const store: Store = { id: "s", channel: "shopee", name: "S", externalShopId: "812345601", status: "connected", autoSync: true, lastSyncAt: null, accessToken: "tok-abc" };
    const order = { externalOrderId: "SN9" } as Order;
    let remote = "PROCESSED";
    let shipFails = false;
    const calls = mockFetch((url) => {
      if (url.pathname.endsWith("get_order_detail")) return { response: { order_list: [{ order_sn: "SN9", order_status: remote }] } };
      if (url.pathname.endsWith("get_shipping_parameter")) return { response: { pickup: { address_list: [{ address_id: 7, time_slot_list: [{ pickup_time_id: "pt1" }] }] } } };
      if (url.pathname.endsWith("ship_order")) {
        remote = "PROCESSED";
        return shipFails ? { error: "logistics.ship_order_failed", message: "Order has been shipped" } : { response: {} };
      }
      if (url.pathname.endsWith("get_tracking_number")) return { response: { tracking_number: "RESI9" } };
      return { response: {} };
    });
    expect(await shopee.shipOrder(store, order)).toEqual({ trackingNo: "RESI9" });
    expect(paths(calls)).not.toContain("/api/v2/logistics/ship_order");

    // Normal path, then a ship_order error while the order did get arranged: success.
    for (const fail of [false, true]) {
      remote = "READY_TO_SHIP";
      shipFails = fail;
      calls.length = 0;
      expect(await shopee.shipOrder(store, order)).toEqual({ trackingNo: "RESI9" });
      expect(calls.find((c) => c.url.pathname.endsWith("ship_order"))!.body).toEqual({ order_sn: "SN9", pickup: { address_id: 7, pickup_time_id: "pt1" } });
    }

    // Cancelled remotely: refused.
    remote = "CANCELLED";
    await expect(shopee.shipOrder(store, order)).rejects.toThrow(/CANCELLED/);
  });
});

// ---------------------------------------------------------------------------

describe("OAuth: every authorized shop becomes a store", () => {
  it("Shopee main account: token/get with main_account_id, one store per shop_id_list entry", async () => {
    const app = await freshApp(ENV);
    const calls = mockFetch((url) => {
      if (url.pathname === "/api/v2/auth/token/get") return { access_token: "A", refresh_token: "R", expire_in: 14400, shop_id_list: [111, 222] };
      if (url.pathname === "/api/v2/shop/get_shop_info") return url.searchParams.get("shop_id") === "111" ? { shop_name: "Toko Satu" } : { error: "x", message: "no" };
      return {};
    });
    const { shopee } = await import("@/lib/marketplaces/shopee");
    const auth = await shopee.exchangeCode("code1", { mainAccountId: "999" });
    expect(calls[0].body).toEqual({ code: "code1", main_account_id: 999, partner_id: 2001234 });
    expect(auth.shops).toEqual([{ externalShopId: "111", name: "Toko Satu" }, { externalShopId: "222" }]);
    const ids = await app.erp.addLiveStore({ channel: "shopee", ...auth });
    expect(ids).toHaveLength(2);
    expect(app.db().stores.filter((s) => ids.includes(s.id)).map((s) => s.name)).toEqual(["Toko Satu", "shopee 222"]);
    // Authorizing again updates the same two stores.
    expect(await app.erp.addLiveStore({ channel: "shopee", ...auth })).toEqual(ids);
  });

  it("Shopee single shop still works", async () => {
    await freshApp(ENV);
    const calls = mockFetch((url) => (url.pathname === "/api/v2/auth/token/get" ? { access_token: "A", refresh_token: "R", expire_in: 14400 } : { shop_name: "Satu" }));
    const { shopee } = await import("@/lib/marketplaces/shopee");
    const auth = await shopee.exchangeCode("c", { shopId: "812345601" });
    expect(calls[0].body).toEqual({ code: "c", shop_id: 812345601, partner_id: 2001234 });
    expect(auth.shops).toEqual([{ externalShopId: "812345601", name: "Satu" }]);
  });

  it("TikTok saves every authorized shop with one shared auth group; an existing cipher is updated, not duplicated", async () => {
    const app = await freshApp(ENV);
    mockFetch((url) => {
      if (url.pathname === "/api/v2/token/get") return { code: 0, data: { access_token: "TA", refresh_token: "TR", access_token_expire_in: S(NOW) + 604800, open_id: "op1" } };
      return { code: 0, data: { shops: [{ cipher: "ROW_7Gx2kQ", name: "Lama" }, { cipher: "ROW_new", name: "Baru" }] } };
    });
    const { tiktok } = await import("@/lib/marketplaces/tiktok");
    const auth = await tiktok.exchangeCode("c", {});
    expect(auth).toMatchObject({ expiresIn: 604800, authGroup: "tts:op1", shops: [{ externalShopId: "ROW_7Gx2kQ", name: "Lama" }, { externalShopId: "ROW_new", name: "Baru" }] });
    const count = app.db().stores.length;
    const ids = await app.erp.addLiveStore({ channel: "tiktok", ...auth });
    expect(ids[0]).toBe("st_tiktok_1");
    expect(app.db().stores.length).toBe(count + 1);
    expect(app.db().stores.filter((s) => ids.includes(s.id)).every((s) => s.authGroup === "tts:op1" && s.accessToken === "TA")).toBe(true);
  });
});

// ---------------------------------------------------------------------------

describe("token encryption at rest", () => {
  it("encrypts with AES-GCM when TOKEN_ENC_KEY is set and decrypts for API calls", async () => {
    const app = await freshApp({ ...ENV, TOKEN_ENC_KEY: "test-key-0123456789-abcdefghijklmnop" });
    const tc = await import("@/lib/token-crypto");
    const a = await tc.encryptToken("secret-token");
    const b = await tc.encryptToken("secret-token");
    expect(a).toMatch(/^enc:v1:/);
    expect(a).not.toBe(b);
    expect(await tc.decryptToken(a)).toBe("secret-token");
    expect(await tc.decryptToken("legacy-plain")).toBe("legacy-plain");

    await app.erp.addLiveStore({ channel: "shopee", accessToken: "ACCESS-123", refreshToken: "REFRESH-456", expiresIn: 14400, shops: [{ externalShopId: "812345601" }] });
    const raw = JSON.stringify(app.db());
    expect(raw).not.toContain("ACCESS-123");
    expect(raw).not.toContain("REFRESH-456");
    only(app, "st_shopee_1", { accessToken: app.db().stores.find((s) => s.id === "st_shopee_1")!.accessToken, refreshToken: app.db().stores.find((s) => s.id === "st_shopee_1")!.refreshToken });
    expect(await app.erp.liveStore("st_shopee_1")).toMatchObject({ accessToken: "ACCESS-123", refreshToken: "REFRESH-456" });
  });

  it("falls back to plaintext with a warning outside production, refuses in production, and fails clearly with a wrong key", async () => {
    await freshApp();
    let tc = await import("@/lib/token-crypto");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await tc.encryptToken("t")).toBe("t");
    expect(warn).toHaveBeenCalledOnce();
    vi.stubEnv("NODE_ENV", "production");
    await expect(tc.encryptToken("t")).rejects.toThrow(/TOKEN_ENC_KEY/);

    vi.stubEnv("TOKEN_ENC_KEY", "key-one-key-one-key-one-key-one");
    const enc = await tc.encryptToken("t");
    vi.stubEnv("TOKEN_ENC_KEY", "key-two-key-two-key-two-key-two");
    await expect(tc.decryptToken(enc)).rejects.toThrow(/TOKEN_ENC_KEY berubah/);
    vi.stubEnv("TOKEN_ENC_KEY", "");
    vi.resetModules();
    tc = await import("@/lib/token-crypto");
    await expect(tc.decryptToken(enc)).rejects.toThrow(/belum di-set/);
  });
});

// ---------------------------------------------------------------------------

describe("Cloudflare scheduled handler", () => {
  it("is a no-op in demo mode and without CRON_SECRET; in live mode it calls /api/cron/sync with the secret", async () => {
    const { scheduledSync } = await import("@/lib/scheduled");
    const handler = vi.fn(async (req: Request) => {
      void req;
      return Response.json({ ok: true });
    });
    expect(await scheduledSync({ MARKETPLACE_MODE: "demo", CRON_SECRET: "s" }, {}, handler)).toEqual({ skipped: "demo" });
    expect(await scheduledSync({}, {}, handler)).toEqual({ skipped: "demo" });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await scheduledSync({ MARKETPLACE_MODE: "live" }, {}, handler)).toEqual({ skipped: "no-secret" });
    expect(handler).not.toHaveBeenCalled();
    vi.spyOn(console, "log").mockImplementation(() => {});
    expect(await scheduledSync({ MARKETPLACE_MODE: "live", CRON_SECRET: "s3cret", APP_URL: "https://drack.online" }, {}, handler)).toEqual({ status: 200 });
    const req = handler.mock.calls[0][0];
    expect(req.url).toBe("https://drack.online/api/cron/sync");
    expect(req.headers.get("authorization")).toBe("Bearer s3cret");
  });

  it("runSync pulls orders then pushes stock (the cron route's work)", async () => {
    const app = await freshApp();
    const r = await app.erp.runSync();
    expect(r).toEqual({ orders: expect.any(Number), stockUpdates: expect.any(Number), failed: 0 });
  });
});

// ---------------------------------------------------------------------------

describe("D1: marketplace calls run outside mutate()", () => {
  async function cfLiveApp() {
    vi.resetModules();
    for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
    const fs = await import("node:fs");
    const path = await import("node:path");
    const { DatabaseSync } = await import("node:sqlite");
    const sql = new DatabaseSync(":memory:");
    sql.exec(fs.readFileSync(path.join(__dirname, "..", "migrations", "0001_documents.sql"), "utf8"));
    const { d1Store } = await import("@/lib/store/d1");
    const real = d1Store({
      prepare: (text: string) => {
        const st = (values: unknown[]): import("@/lib/store/d1").D1StatementLike & { exec(): void } => ({
          bind: (...v: unknown[]) => st(v),
          all: async <T,>() => ({ results: sql.prepare(text).all(...(values as never[])) as T[] }),
          run: async () => sql.prepare(text).run(...(values as never[])),
          exec: () => void sql.prepare(text).run(...(values as never[])),
        });
        return st([]);
      },
      async batch(stmts) {
        sql.exec("BEGIN");
        try {
          for (const s of stmts) (s as unknown as { exec(): void }).exec();
          sql.exec("COMMIT");
        } catch (e) {
          sql.exec("ROLLBACK");
          throw e;
        }
        return [];
      },
    });
    let conflicts = 0;
    const store = {
      ...real,
      async save(docs: Parameters<typeof real.save>[0]) {
        if (conflicts > 0) {
          conflicts--;
          return false;
        }
        return real.save(docs);
      },
    };
    const snap = await import("@/lib/store/snapshot");
    snap.setRemoteStoreForTests(store);
    const dbm = await import("@/lib/db");
    const erp = await import("@/lib/erp");
    return { snap, dbm, erp, conflict: () => conflicts++ };
  }

  it("a version conflict re-applies fetched orders without calling the marketplace again", async () => {
    const { snap, dbm, erp, conflict } = await cfLiveApp();
    await snap.withScope(async () => {
      await snap.mutate(() => dbm.writeDB((db) => db.stores.forEach((s) => Object.assign(s, { status: s.channel === "shopee" ? "connected" : "expired", accessToken: "tok-abc" }))));
    });
    const calls = mockFetch((url) => {
      if (url.pathname.endsWith("get_order_list")) return { response: { order_list: [{ order_sn: "D1" }], more: false } };
      if (url.pathname.endsWith("get_order_detail")) return { response: { order_list: [{ order_sn: "D1", order_status: "UNPAID", create_time: S(NOW), total_amount: 1, item_list: [] }] } };
      return { response: {} };
    });
    conflict();
    await snap.withScope(() => erp.pullOrders());
    expect(paths(calls)).toEqual(["/api/v2/order/get_order_list", "/api/v2/order/get_order_detail"]);
    const orders = await snap.withScope(async () => {
      await snap.loadSnapshot();
      return dbm.readDB().orders.filter((o) => o.externalOrderId === "D1");
    });
    expect(orders).toHaveLength(1);
  });

  it("a stock change inside mutate() pushes to the marketplace only after it is saved", async () => {
    const { snap, dbm, erp } = await cfLiveApp();
    await snap.withScope(async () => {
      await snap.mutate(() => dbm.writeDB((db) => db.stores.forEach((s) => Object.assign(s, { status: s.channel === "shopee" ? "connected" : "expired", accessToken: "tok-abc" }))));
    });
    const seen: boolean[] = [];
    const calls = mockFetch(() => ({ response: {} }));
    await snap.withScope(() =>
      snap.mutate(async () => {
        await erp.adjustStock({ sku: "TAS-TOTE-CNV", warehouseId: "wh_jkt", mode: "in", qty: 3, note: "" });
        seen.push(calls.length > 0);
      }),
    );
    // Nothing was pushed while the mutation ran; the push happened after the save.
    expect(seen).toEqual([false]);
    expect(calls.filter((c) => c.url.pathname.endsWith("update_stock")).length).toBeGreaterThan(0);
    const listing = await snap.withScope(async () => {
      await snap.loadSnapshot();
      const db = dbm.readDB();
      return db.listings.find((l) => l.storeId === "st_shopee_1" && l.sku === "TAS-TOTE-CNV")!.stock === erp.pushQty(db, "TAS-TOTE-CNV");
    });
    expect(listing).toBe(true);
  });
});

