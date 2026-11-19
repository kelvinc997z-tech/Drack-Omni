import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Listing, Store } from "@/lib/types";
import { freshApp, orderOf } from "./helpers";

const hmac = (key: string, base: string) => crypto.createHmac("sha256", key).update(base).digest("hex");
const NOW = Date.parse("2026-11-13T05:00:00Z");
const TS = String(NOW / 1000);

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

type Call = { url: URL; init: RequestInit };
function mockFetch(handler: (url: URL, init: RequestInit) => unknown) {
  const calls: Call[] = [];
  const fn = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));
    calls.push({ url, init });
    return Response.json(handler(url, init));
  });
  vi.stubGlobal("fetch", fn);
  return calls;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("request signing", () => {
  it("shopeeSign = HMAC-SHA256(partner_key, partner_id+path+timestamp+access_token+shop_id) hex", async () => {
    const { shopeeSign } = await import("@/lib/marketplaces/shopee");
    const base = `2001234/api/v2/product/update_stock1763010000tok-abc812345601`;
    expect(shopeeSign("shpk-secret", base)).toBe(hmac("shpk-secret", base));
    expect(shopeeSign("shpk-secret", base)).toMatch(/^[0-9a-f]{64}$/);
    expect(shopeeSign("other", base)).not.toBe(shopeeSign("shpk-secret", base));
  });

  it("tiktokSign wraps path + sorted params (minus sign/access_token) + body in the secret", async () => {
    const { tiktokSign } = await import("@/lib/marketplaces/tiktok");
    const query = { timestamp: "1763010000", app_key: "ttkey", shop_cipher: "ROW_x", sign: "ignored", access_token: "ignored", page_size: "50" };
    const body = '{"update_time_ge":1}';
    const expected = hmac("tt-secret", `tt-secret/order/202309/orders/searchapp_keyttkeypage_size50shop_cipherROW_xtimestamp1763010000${body}tt-secret`);
    expect(tiktokSign("tt-secret", "/order/202309/orders/search", query, body)).toBe(expected);
    // No body: nothing is appended between params and the trailing secret.
    expect(tiktokSign("tt-secret", "/p", { b: "2", a: "1" })).toBe(hmac("tt-secret", "tt-secret/pa1b2tt-secret"));
    // Param order must not matter.
    expect(tiktokSign("tt-secret", "/p", { a: "1", b: "2" })).toBe(tiktokSign("tt-secret", "/p", { b: "2", a: "1" }));
  });
});

const shopeeStore: Store = { id: "st_shopee_1", channel: "shopee", name: "S", externalShopId: "812345601", status: "connected", autoSync: true, lastSyncAt: null, accessToken: "tok-abc" };
const ttStore: Store = { id: "st_tiktok_1", channel: "tiktok", name: "T", externalShopId: "ROW_7Gx2kQ", status: "connected", autoSync: true, lastSyncAt: null, accessToken: "tt-tok" };
const listing = (externalItemId: string): Listing => ({ id: "ls_x", storeId: "s", sku: "X", externalItemId, title: "t", price: 1, stock: 0, status: "active", lastSyncedAt: null });

function expectShopeeSigned(c: Call, path: string, withShop = true) {
  const p = c.url.searchParams;
  expect(c.url.origin + c.url.pathname).toBe(`https://shopee.test${path}`);
  expect(p.get("partner_id")).toBe("2001234");
  expect(p.get("timestamp")).toBe(TS);
  const base = withShop ? `2001234${path}${TS}tok-abc812345601` : `2001234${path}${TS}`;
  expect(p.get("sign")).toBe(hmac("shpk-secret", base));
  if (withShop) {
    expect(p.get("access_token")).toBe("tok-abc");
    expect(p.get("shop_id")).toBe("812345601");
  }
}

function expectTiktokSigned(c: Call, path: string) {
  const q = Object.fromEntries(c.url.searchParams);
  expect(c.url.origin + c.url.pathname).toBe(`https://tiktok.test${path}`);
  expect(q.app_key).toBe("ttkey");
  expect(q.timestamp).toBe(TS);
  expect(q.shop_cipher).toBe("ROW_7Gx2kQ");
  expect(q.access_token).toBeUndefined();
  const params = Object.keys(q).filter((k) => k !== "sign").sort().map((k) => k + q[k]).join("");
  expect(q.sign).toBe(hmac("tt-secret", `tt-secret${path}${params}${(c.init.body as string | undefined) ?? ""}tt-secret`));
  expect((c.init.headers as Record<string, string>)["x-tts-access-token"]).toBe("tt-tok");
}

describe("Shopee live adapter", () => {
  beforeEach(async () => {
    await freshApp(ENV);
  });

  it("updateStock POSTs a signed update_stock request", async () => {
    const calls = mockFetch(() => ({ response: {} }));
    const { shopee } = await import("@/lib/marketplaces/shopee");
    await shopee.updateStock(shopeeStore, listing("2200000001"), 17);
    expect(calls).toHaveLength(1);
    expectShopeeSigned(calls[0], "/api/v2/product/update_stock");
    expect(calls[0].init.method).toBe("POST");
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ item_id: 2200000001, stock_list: [{ model_id: 0, seller_stock: [{ stock: 17 }] }] });
  });

  it("surfaces API errors as MarketplaceError", async () => {
    mockFetch(() => ({ error: "error_auth", message: "Invalid access_token" }));
    const { shopee } = await import("@/lib/marketplaces/shopee");
    await expect(shopee.updateStock(shopeeStore, listing("1"), 1)).rejects.toThrow("[shopee] Invalid access_token");
  });

  it("fetchOrders pages the order list, then maps order details", async () => {
    const calls = mockFetch((url) => {
      if (url.pathname.endsWith("get_order_list")) {
        return url.searchParams.get("cursor")
          ? { response: { order_list: [{ order_sn: "SN2" }], more: false, next_cursor: "" } }
          : { response: { order_list: [{ order_sn: "SN1" }], more: true, next_cursor: "c1" } };
      }
      return {
        response: {
          order_list: [
            { order_sn: "SN1", order_status: "READY_TO_SHIP", create_time: 1763000000, recipient_address: { name: "Ani", city: "Bandung" }, total_amount: 130000, estimated_shipping_fee: 12000, shipping_carrier: "SPX Express",
              item_list: [{ item_id: 2200000001, item_name: "Kemeja", model_quantity_purchased: 2, model_discounted_price: 59000 }] },
            { order_sn: "SN2", order_status: "WEIRD_NEW_STATUS", create_time: 1763000100, buyer_username: "bob", total_amount: 1, item_list: [] },
          ],
        },
      };
    });
    const { shopee } = await import("@/lib/marketplaces/shopee");
    const since = new Date(NOW - 3600_000);
    const orders = await shopee.fetchOrders(shopeeStore, since);
    expect(calls.map((c) => c.url.pathname)).toEqual(["/api/v2/order/get_order_list", "/api/v2/order/get_order_list", "/api/v2/order/get_order_detail"]);
    calls.forEach((c) => expectShopeeSigned(c, c.url.pathname));
    const q = calls[0].url.searchParams;
    expect(q.get("time_range_field")).toBe("update_time");
    expect(q.get("time_from")).toBe(String((NOW - 3600_000) / 1000));
    expect(q.get("time_to")).toBe(TS);
    expect(calls[1].url.searchParams.get("cursor")).toBe("c1");
    expect(calls[2].url.searchParams.get("order_sn_list")).toBe("SN1,SN2");
    expect(orders[0]).toEqual({
      externalOrderId: "SN1", createdAt: new Date(1763000000 * 1000).toISOString(), buyerName: "Ani", buyerCity: "Bandung",
      items: [{ externalItemId: "2200000001", name: "Kemeja", qty: 2, price: 59000 }],
      subtotal: 118000, shippingFee: 12000, platformFee: 0, total: 130000, status: "to_process", courier: "SPX Express", trackingNo: null,
    });
    // Unknown statuses are reported, never guessed as to_process.
    expect(orders[1]).toMatchObject({ buyerName: "bob", buyerCity: "-", status: null, unknownStatus: "WEIRD_NEW_STATUS", courier: "-" });
  });

  it("fails clearly when credentials are missing", async () => {
    await freshApp({ ...ENV, SHOPEE_PARTNER_KEY: "" });
    const { shopee } = await import("@/lib/marketplaces/shopee");
    await expect(shopee.updateStock(shopeeStore, listing("1"), 1)).rejects.toThrow(/SHOPEE_PARTNER_ID/);
  });
});

describe("TikTok / Tokopedia live adapter", () => {
  beforeEach(async () => {
    await freshApp(ENV);
  });

  it("updateStock reads the product's SKUs then POSTs a signed update for this listing's SKU only", async () => {
    const calls = mockFetch((url) =>
      url.pathname.endsWith("/inventory/update")
        ? { code: 0, message: "ok", data: {} }
        : { code: 0, message: "ok", data: { skus: [{ id: "sku-1", inventory: [{ warehouse_id: "w9" }] }, { id: "sku-2", inventory: [] }] } },
    );
    const { tiktok } = await import("@/lib/marketplaces/tiktok");
    await tiktok.updateStock(ttStore, { ...listing("1729000000002"), externalModelId: "sku-1" }, 5);
    expect(calls.map((c) => [c.init.method, c.url.pathname])).toEqual([
      ["GET", "/product/202309/products/1729000000002"],
      ["POST", "/product/202309/products/1729000000002/inventory/update"],
    ]);
    calls.forEach((c) => expectTiktokSigned(c, c.url.pathname));
    expect(JSON.parse(calls[1].init.body as string)).toEqual({ skus: [{ id: "sku-1", inventory: [{ warehouse_id: "w9", quantity: 5 }] }] });
    // A listing without a SKU id on a multi-variant product is refused instead of setting every variant.
    await expect(tiktok.updateStock(ttStore, listing("1729000000002"), 5)).rejects.toThrow(/2 varian/);
  });

  it("fetchOrders pages with page_token and groups per-unit line items", async () => {
    const calls = mockFetch((url) =>
      url.searchParams.get("page_token")
        ? { code: 0, message: "", data: { orders: [] } }
        : {
            code: 0, message: "",
            data: {
              next_page_token: "p2",
              orders: [{
                id: "5779001", status: "AWAITING_COLLECTION", create_time: 1763000000, shipping_provider: "J&T Express", tracking_number: "JT1",
                recipient_address: { name: "Citra", district_info: [{ address_level_name: "Province", address_name: "Jawa Barat" }, { address_level_name: "City", address_name: "Depok" }] },
                payment: { total_amount: "127000", shipping_fee: "9000", sub_total: "118000" },
                line_items: [
                  { product_id: "P1", product_name: "Kaos", sale_price: "59000" },
                  { product_id: "P1", product_name: "Kaos", sale_price: "59000" },
                ],
              }],
            },
          },
    );
    const { tokopedia } = await import("@/lib/marketplaces/tiktok");
    const orders = await tokopedia.fetchOrders(ttStore, new Date(NOW - 60_000));
    expect(calls).toHaveLength(2);
    calls.forEach((c) => {
      expect(c.init.method).toBe("POST");
      expectTiktokSigned(c, "/order/202309/orders/search");
      expect(JSON.parse(c.init.body as string)).toEqual({ update_time_ge: (NOW - 60_000) / 1000 });
    });
    expect(calls[0].url.searchParams.get("page_size")).toBe("50");
    expect(calls[1].url.searchParams.get("page_token")).toBe("p2");
    expect(orders).toEqual([{
      externalOrderId: "5779001", createdAt: new Date(1763000000 * 1000).toISOString(), buyerName: "Citra", buyerCity: "Depok",
      items: [{ externalItemId: "P1", name: "Kaos", qty: 2, price: 59000 }],
      subtotal: 118000, shippingFee: 9000, platformFee: 0, total: 127000, status: "ready_to_ship", courier: "J&T Express", trackingNo: "JT1",
    }]);
  });

  it("non-zero code becomes a MarketplaceError", async () => {
    mockFetch(() => ({ code: 105002, message: "Expired credentials", data: null }));
    const { tiktok } = await import("@/lib/marketplaces/tiktok");
    await expect(tiktok.fetchOrders(ttStore, new Date())).rejects.toThrow("[tiktok] Expired credentials");
  });
});

describe("live pullOrders end-to-end (mocked Shopee)", () => {
  it("creates orders, maps listings, applies stock once, and pushes stock", async () => {
    const app = await freshApp(ENV);
    // Only the Shopee store is connected for this test.
    app.dbm.writeDB((db) => db.stores.forEach((s) => Object.assign(s, { status: s.channel === "shopee" ? "connected" : "expired", accessToken: "tok-abc" })));
    const listingRow = app.db().listings.find((l) => l.storeId === "st_shopee_1" && l.sku === "TAS-TOTE-CNV")!;
    let remoteStatus = "READY_TO_SHIP";
    const calls = mockFetch((url) => {
      if (url.pathname.endsWith("get_order_list")) return { response: { order_list: [{ order_sn: "SNX" }], more: false, next_cursor: "" } };
      if (url.pathname.endsWith("get_order_detail"))
        return { response: { order_list: [{ order_sn: "SNX", order_status: remoteStatus, create_time: 1763000000, total_amount: 1, item_list: [
          { item_id: Number(listingRow.externalItemId), item_name: "Tote", model_quantity_purchased: 2, model_discounted_price: 75000 },
          { item_id: 999, item_name: "Unknown listing", model_quantity_purchased: 1, model_discounted_price: 1000 },
        ] }] } };
      return { response: {} };
    });
    const sku = "TAS-TOTE-CNV";
    const total = () => app.db().stock.filter((s) => s.sku === sku).reduce((a, s) => a + s.onHand, 0);
    const onHand0 = total();
    const avail0 = app.erp.stockOf(app.db(), sku).available;

    expect(await app.erp.pullOrders()).toBe(1);
    const o = app.db().orders.find((x) => x.externalOrderId === "SNX")!;
    expect(o.items.map((i) => i.sku)).toEqual([sku, null]);
    expect(o).toMatchObject({ status: "to_process", stockReserved: true, platformFee: Math.round(151000 * 0.08) });
    expect(app.erp.stockOf(app.db(), sku).available).toBe(avail0 - 2);
    const push = calls.find((c) => c.url.pathname === "/api/v2/product/update_stock")!;
    expect(JSON.parse(push.init.body as string).stock_list[0].seller_stock[0].stock).toBe(avail0 - 2);
    expect(listingRow.stock).toBe(avail0 - 2);

    remoteStatus = "SHIPPED";
    await app.erp.pullOrders();
    remoteStatus = "COMPLETED";
    await app.erp.pullOrders();
    expect(orderOf(app.db(), o.id)).toMatchObject({ status: "completed", stockDeducted: true, stockReserved: false });
    expect(total()).toBe(onHand0 - 2);
    expect(app.db().syncLogs.filter((l) => l.kind === "orders").every((l) => l.ok)).toBe(true);
  });

  it("logs a failed pull and keeps going", async () => {
    const app = await freshApp(ENV);
    app.dbm.writeDB((db) => (db.stores.find((s) => s.id === "st_shopee_1")!.accessToken = "tok-abc"));
    mockFetch(() => ({ error: "error_auth", message: "nope" }));
    await app.erp.pullOrders("st_shopee_1");
    expect(app.db().syncLogs.at(-1)).toMatchObject({ storeId: "st_shopee_1", kind: "orders", ok: false });
  });

  it("copyListing is refused in live mode", async () => {
    const app = await freshApp(ENV);
    await expect(app.erp.copyListing("ls_1", "st_tiktok_1")).rejects.toThrow(/belum didukung/);
  });
});
