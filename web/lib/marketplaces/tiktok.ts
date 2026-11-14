import "server-only";
import crypto from "node:crypto";
import type { Channel, OrderStatus } from "../types";
import { MarketplaceError, type MarketplaceAdapter, type RemoteOrder } from "./types";

/**
 * TikTok Shop Partner API (version 202309). Tokopedia stores are managed through
 * the same API since the TikTok–Tokopedia merger, so one adapter serves both.
 * Docs: https://partner.tiktokshop.com/docv2
 *
 * Env:
 *   TIKTOK_APP_KEY, TIKTOK_APP_SECRET, TIKTOK_SERVICE_ID
 *   TIKTOK_HOST (default https://open-api.tiktokglobalshop.com)
 */
const HOST = process.env.TIKTOK_HOST ?? "https://open-api.tiktokglobalshop.com";
const AUTH_HOST = "https://auth.tiktok-shops.com";

function creds() {
  const appKey = process.env.TIKTOK_APP_KEY;
  const appSecret = process.env.TIKTOK_APP_SECRET;
  if (!appKey || !appSecret) throw new MarketplaceError("tiktok", "TIKTOK_APP_KEY / TIKTOK_APP_SECRET belum di-set");
  return { appKey, appSecret };
}

/**
 * TikTok Shop signature:
 *  1. take query params except `sign` and `access_token`, sort by key, concat key+value
 *  2. prepend the request path, append the raw JSON body (if any)
 *  3. wrap with app_secret on both sides, HMAC-SHA256 with app_secret, hex
 */
export function tiktokSign(appSecret: string, path: string, query: Record<string, string>, body?: string) {
  const params = Object.keys(query)
    .filter((k) => k !== "sign" && k !== "access_token")
    .sort()
    .map((k) => `${k}${query[k]}`)
    .join("");
  const base = `${appSecret}${path}${params}${body ?? ""}${appSecret}`;
  return crypto.createHmac("sha256", appSecret).update(base).digest("hex");
}

async function call<T>(
  path: string,
  opts: { method?: "GET" | "POST" | "PUT"; query?: Record<string, string | number>; body?: unknown; accessToken?: string; shopCipher?: string } = {},
): Promise<T> {
  const { appKey, appSecret } = creds();
  const query: Record<string, string> = { app_key: appKey, timestamp: String(Math.floor(Date.now() / 1000)) };
  if (opts.shopCipher) query.shop_cipher = opts.shopCipher;
  for (const [k, v] of Object.entries(opts.query ?? {})) query[k] = String(v);
  const body = opts.body ? JSON.stringify(opts.body) : undefined;
  query.sign = tiktokSign(appSecret, path, query, body);

  const res = await fetch(`${HOST}${path}?${new URLSearchParams(query)}`, {
    method: opts.method ?? "GET",
    headers: { "Content-Type": "application/json", ...(opts.accessToken ? { "x-tts-access-token": opts.accessToken } : {}) },
    body,
    cache: "no-store",
  });
  const json = (await res.json()) as { code: number; message: string; data: T };
  if (!res.ok || json.code !== 0) throw new MarketplaceError("tiktok", json.message || res.statusText, json);
  return json.data;
}

const STATUS_MAP: Record<string, OrderStatus> = {
  UNPAID: "unpaid",
  ON_HOLD: "to_process",
  AWAITING_SHIPMENT: "to_process",
  PARTIALLY_SHIPPING: "ready_to_ship",
  AWAITING_COLLECTION: "ready_to_ship",
  IN_TRANSIT: "shipped",
  DELIVERED: "shipped",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
};

type TtsOrder = {
  id: string;
  status: string;
  create_time: number;
  recipient_address?: { name?: string; district_info?: { address_level_name: string; address_name: string }[] };
  payment: { total_amount: string; shipping_fee: string; sub_total: string };
  shipping_provider?: string;
  tracking_number?: string;
  line_items: { product_id: string; product_name: string; sale_price: string; package_id?: string }[];
};

function toRemote(o: TtsOrder): RemoteOrder {
  // TikTok returns one line item per unit; group by product.
  const grouped = new Map<string, { externalItemId: string; name: string; qty: number; price: number }>();
  for (const li of o.line_items) {
    const g = grouped.get(li.product_id) ?? { externalItemId: li.product_id, name: li.product_name, qty: 0, price: Number(li.sale_price) };
    g.qty += 1;
    grouped.set(li.product_id, g);
  }
  const city = o.recipient_address?.district_info?.find((d) => /city|kota|kabupaten/i.test(d.address_level_name))?.address_name;
  return {
    externalOrderId: o.id,
    createdAt: new Date(o.create_time * 1000).toISOString(),
    buyerName: o.recipient_address?.name ?? "-",
    buyerCity: city ?? "-",
    items: [...grouped.values()],
    subtotal: Number(o.payment.sub_total),
    shippingFee: Number(o.payment.shipping_fee),
    platformFee: 0,
    total: Number(o.payment.total_amount),
    status: STATUS_MAP[o.status] ?? "to_process",
    courier: o.shipping_provider ?? "-",
    trackingNo: o.tracking_number ?? null,
  };
}

function makeAdapter(channel: Channel): MarketplaceAdapter {
  return {
    channel,

    authorizeUrl(redirectUrl) {
      const serviceId = process.env.TIKTOK_SERVICE_ID;
      if (!serviceId) throw new MarketplaceError(channel, "TIKTOK_SERVICE_ID belum di-set");
      // The redirect URL itself is configured in the Partner Center; state carries it for reference.
      return `https://services.tiktokshop.com/open/authorize?service_id=${encodeURIComponent(serviceId)}&state=${encodeURIComponent(redirectUrl)}`;
    },

    async exchangeCode(code) {
      const { appKey, appSecret } = creds();
      const q = new URLSearchParams({ app_key: appKey, app_secret: appSecret, auth_code: code, grant_type: "authorized_code" });
      const res = await fetch(`${AUTH_HOST}/api/v2/token/get?${q}`, { cache: "no-store" });
      const json = (await res.json()) as { code: number; message: string; data: { access_token: string; refresh_token: string; access_token_expire_in: number } };
      if (json.code !== 0) throw new MarketplaceError(channel, json.message, json);
      // Shop cipher is needed for every shop-scoped call.
      const shops = await call<{ shops: { cipher: string; name: string }[] }>("/authorization/202309/shops", { accessToken: json.data.access_token });
      return {
        accessToken: json.data.access_token,
        refreshToken: json.data.refresh_token,
        expiresIn: json.data.access_token_expire_in - Math.floor(Date.now() / 1000),
        externalShopId: shops.shops[0]?.cipher ?? "",
      };
    },

    async fetchOrders(store, since) {
      const out: RemoteOrder[] = [];
      let pageToken = "";
      do {
        const data = await call<{ orders: TtsOrder[]; next_page_token?: string }>("/order/202309/orders/search", {
          method: "POST",
          accessToken: store.accessToken,
          shopCipher: store.externalShopId,
          query: { page_size: 50, ...(pageToken ? { page_token: pageToken } : {}) },
          body: { update_time_ge: Math.floor(since.getTime() / 1000) },
        });
        out.push(...(data.orders ?? []).map(toRemote));
        pageToken = data.next_page_token ?? "";
      } while (pageToken);
      return out;
    },

    async updateStock(store, listing, qty) {
      // Look up the SKU id(s) of the product, then set inventory.
      const product = await call<{ skus: { id: string; inventory: { warehouse_id: string }[] }[] }>(
        `/product/202309/products/${listing.externalItemId}`,
        { accessToken: store.accessToken, shopCipher: store.externalShopId },
      );
      await call(`/product/202309/products/${listing.externalItemId}/inventory/update`, {
        method: "POST",
        accessToken: store.accessToken,
        shopCipher: store.externalShopId,
        body: {
          skus: product.skus.map((s) => ({ id: s.id, inventory: [{ warehouse_id: s.inventory[0]?.warehouse_id, quantity: qty }] })),
        },
      });
    },

    async shipOrder(store, order) {
      const detail = await call<{ orders: TtsOrder[] }>("/order/202309/orders", {
        accessToken: store.accessToken,
        shopCipher: store.externalShopId,
        query: { ids: order.externalOrderId },
      });
      const pkg = detail.orders[0]?.line_items.find((l) => l.package_id)?.package_id;
      if (!pkg) throw new MarketplaceError(channel, `Package untuk order ${order.externalOrderId} tidak ditemukan`);
      await call(`/fulfillment/202309/packages/${pkg}/ship`, {
        method: "POST",
        accessToken: store.accessToken,
        shopCipher: store.externalShopId,
        body: { handover_method: "PICKUP" },
      });
      const after = await call<{ orders: TtsOrder[] }>("/order/202309/orders", {
        accessToken: store.accessToken,
        shopCipher: store.externalShopId,
        query: { ids: order.externalOrderId },
      });
      return { trackingNo: after.orders[0]?.tracking_number ?? null };
    },
  };
}

export const tiktok = makeAdapter("tiktok");
export const tokopedia = makeAdapter("tokopedia");
