import "server-only";
import crypto from "node:crypto";
import type { Channel, OrderStatus, Store } from "../types";
import { requestJson } from "./http";
import { MarketplaceError, type MarketplaceAdapter, type RemoteListing, type RemoteOrder } from "./types";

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
  opts: { method?: "GET" | "POST" | "PUT"; query?: Record<string, string | number>; body?: unknown; accessToken?: string; shopCipher?: string; retryNetwork?: boolean } = {},
  channel: Channel = "tiktok",
): Promise<T> {
  const { appKey, appSecret } = creds();
  const query: Record<string, string> = { app_key: appKey, timestamp: String(Math.floor(Date.now() / 1000)) };
  if (opts.shopCipher) query.shop_cipher = opts.shopCipher;
  for (const [k, v] of Object.entries(opts.query ?? {})) query[k] = String(v);
  const body = opts.body ? JSON.stringify(opts.body) : undefined;
  query.sign = tiktokSign(appSecret, path, query, body);

  const { res, json } = await requestJson(
    channel,
    `${HOST}${path}?${new URLSearchParams(query)}`,
    { method: opts.method ?? "GET", headers: { "Content-Type": "application/json", ...(opts.accessToken ? { "x-tts-access-token": opts.accessToken } : {}) }, body },
    { retryNetwork: opts.retryNetwork },
  );
  const j = (json ?? {}) as { code?: number; message?: string; data: T };
  if (!res.ok || j.code !== 0) throw new MarketplaceError(channel, j.message || res.statusText || `HTTP ${res.status}`, j);
  return j.data;
}

/** Token endpoints live on the auth host and take the app secret as a query parameter (no signature). */
async function tokenCall(channel: Channel, path: string, params: Record<string, string>) {
  const { appKey, appSecret } = creds();
  const q = new URLSearchParams({ app_key: appKey, app_secret: appSecret, ...params });
  const { res, json } = await requestJson(channel, `${AUTH_HOST}${path}?${q}`, {}, { retryNetwork: false });
  const j = (json ?? {}) as { code?: number; message?: string; data?: { access_token: string; refresh_token: string; access_token_expire_in: number; open_id?: string } };
  if (!res.ok || j.code !== 0 || !j.data) throw new MarketplaceError(channel, j.message || `HTTP ${res.status}`, j);
  return { ...j.data, accessToken: j.data.access_token, refreshToken: j.data.refresh_token, expiresIn: j.data.access_token_expire_in - Math.floor(Date.now() / 1000) };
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
  update_time?: number;
  recipient_address?: { name?: string; district_info?: { address_level_name: string; address_name: string }[] };
  payment: { total_amount: string; shipping_fee: string; sub_total: string };
  shipping_provider?: string;
  tracking_number?: string;
  line_items: { product_id: string; sku_id?: string; product_name: string; sku_name?: string; sale_price: string; package_id?: string }[];
};

type TtsSku = { id: string; seller_sku?: string; price?: { tax_exclusive_price?: string; sale_price?: string }; inventory?: { warehouse_id?: string; quantity?: number }[]; sales_attributes?: { name?: string; value_name?: string }[] };

function toRemote(o: TtsOrder): RemoteOrder {
  // TikTok returns one line item per unit; group by variant (SKU).
  const grouped = new Map<string, RemoteOrder["items"][number]>();
  for (const li of o.line_items ?? []) {
    const key = li.sku_id ? `${li.product_id}:${li.sku_id}` : li.product_id;
    const g = grouped.get(key) ?? {
      externalItemId: li.product_id,
      ...(li.sku_id ? { externalModelId: li.sku_id } : {}),
      name: li.sku_name && li.sku_name !== "Default" ? `${li.product_name} - ${li.sku_name}` : li.product_name,
      qty: 0,
      price: Number(li.sale_price),
    };
    g.qty += 1;
    grouped.set(key, g);
  }
  const city = o.recipient_address?.district_info?.find((d) => /city|kota|kabupaten/i.test(d.address_level_name))?.address_name;
  const known = Object.hasOwn(STATUS_MAP, o.status);
  return {
    externalOrderId: o.id,
    createdAt: new Date(o.create_time * 1000).toISOString(),
    ...(o.update_time ? { updatedAt: new Date(o.update_time * 1000).toISOString() } : {}),
    buyerName: o.recipient_address?.name ?? "-",
    buyerCity: city ?? "-",
    items: [...grouped.values()],
    subtotal: Number(o.payment?.sub_total ?? 0),
    shippingFee: Number(o.payment?.shipping_fee ?? 0),
    platformFee: 0,
    total: Number(o.payment?.total_amount ?? 0),
    status: known ? STATUS_MAP[o.status] : null,
    ...(known ? {} : { unknownStatus: o.status }),
    courier: o.shipping_provider ?? "-",
    trackingNo: o.tracking_number || null,
  };
}

/** Get Authorized Shops (202309): id, name, region, seller_type (LOCAL / CROSS_BORDER), cipher, code. */
type TtsShop = { cipher: string; name?: string; region?: string; seller_type?: string; code?: string; platform?: string; shop_type?: string };

/**
 * TikTok Shop or Tokopedia. One Partner app (one redirect URL) authorizes both, so the channel comes from
 * the shop, not from the callback URL. The documented shop fields have no Tokopedia flag; a shop is
 * Tokopedia only when a field explicitly says so, otherwise TikTok Shop, and the owner can switch the
 * channel on the Toko page.
 */
export function shopChannel(shop: Partial<TtsShop>): Channel {
  return [shop.platform, shop.shop_type, shop.seller_type].some((v) => /tokopedia/i.test(String(v ?? ""))) ? "tokopedia" : "tiktok";
}

/**
 * Harmless key check without a shop token: exchange a fake auth code. TikTok answers with an error either way;
 * the message says whether it rejected the app credentials or only the (fake) code. Anything else is "unknown":
 * better to say so than to claim the keys work.
 */
export async function checkTiktokKeys(): Promise<{ status: "accepted" | "rejected" | "unknown"; message: string }> {
  const { appKey, appSecret } = creds();
  const q = new URLSearchParams({ app_key: appKey, app_secret: appSecret, auth_code: "drack-selfcheck", grant_type: "authorized_code" });
  const { res, json } = await requestJson("tiktok", `${AUTH_HOST}/api/v2/token/get?${q}`, {}, { retryNetwork: false });
  const j = (json ?? {}) as { code?: number; message?: string };
  const text = j.message ?? "";
  const message = `[${j.code ?? `HTTP ${res.status}`}] ${text || "tanpa pesan"}`;
  if (/app[\s_-]?(key|secret)|appkey|signature|invalid app|app not exist|client/i.test(text)) return { status: "rejected", message };
  if (/auth[\s_-]?code|authorization code|code (is )?(invalid|expired)|invalid code/i.test(text)) return { status: "accepted", message };
  return { status: "unknown", message };
}

function makeAdapter(channel: Channel): MarketplaceAdapter {
  const scoped = (store: Store) => ({ accessToken: store.accessToken, shopCipher: store.externalShopId });
  const productSkus = async (store: Store, productId: string) =>
    (await call<{ skus?: TtsSku[] }>(`/product/202309/products/${productId}`, scoped(store), channel)).skus ?? [];

  return {
    channel,
    // Access tokens live 7 days.
    refreshMarginMs: 24 * 60 * 60 * 1000,

    authorizeUrl(redirectUrl) {
      const serviceId = process.env.TIKTOK_SERVICE_ID;
      if (!serviceId) throw new MarketplaceError(channel, "TIKTOK_SERVICE_ID belum di-set");
      // The redirect URL itself is configured in the Partner Center; state carries it for reference.
      return `https://services.tiktokshop.com/open/authorize?service_id=${encodeURIComponent(serviceId)}&state=${encodeURIComponent(redirectUrl)}`;
    },

    async exchangeCode(code) {
      const t = await tokenCall(channel, "/api/v2/token/get", { auth_code: code, grant_type: "authorized_code" });
      // One seller token covers every authorized shop; the shop cipher is needed for every shop-scoped call.
      const r = await call<{ shops?: TtsShop[] }>("/authorization/202309/shops", { accessToken: t.accessToken }, channel);
      const shops = (r.shops ?? []).filter((s) => s.cipher).map((s) => ({ externalShopId: s.cipher, ...(s.name ? { name: s.name } : {}), channel: shopChannel(s) }));
      if (!shops.length) throw new MarketplaceError(channel, "Tidak ada toko yang diotorisasi");
      return { accessToken: t.accessToken, refreshToken: t.refreshToken, expiresIn: t.expiresIn, shops, authGroup: `tts:${t.open_id || shops[0].externalShopId}` };
    },

    async refreshToken(store) {
      if (!store.refreshToken) throw new MarketplaceError(channel, "Refresh token tidak ada");
      const t = await tokenCall(channel, "/api/v2/token/refresh", { refresh_token: store.refreshToken, grant_type: "refresh_token" });
      return { accessToken: t.accessToken, refreshToken: t.refreshToken, expiresIn: t.expiresIn };
    },

    async fetchListings(store) {
      const out: RemoteListing[] = [];
      let pageToken = "";
      do {
        const data = await call<{ products?: { id: string; title: string; skus?: TtsSku[] }[]; next_page_token?: string }>(
          "/product/202309/products/search",
          { ...scoped(store), method: "POST", query: { page_size: 100, ...(pageToken ? { page_token: pageToken } : {}) }, body: { status: "ACTIVATE" } },
          channel,
        );
        for (const p of data.products ?? []) {
          let skus = p.skus ?? [];
          // The search result has no variant names; read them from the product when there are several SKUs.
          if (skus.length > 1) {
            const detail = new Map((await productSkus(store, p.id)).map((s) => [s.id, s]));
            skus = skus.map((s) => ({ ...s, sales_attributes: detail.get(s.id)?.sales_attributes ?? s.sales_attributes }));
          }
          for (const s of skus) {
            const attrs = (s.sales_attributes ?? []).map((a) => a.value_name).filter(Boolean);
            out.push({
              externalItemId: p.id,
              externalModelId: s.id,
              title: attrs.length && skus.length > 1 ? `${p.title} - ${attrs.join(", ")}` : p.title,
              ...(s.seller_sku ? { sellerSku: s.seller_sku } : {}),
              price: Number(s.price?.sale_price ?? s.price?.tax_exclusive_price ?? 0),
              stock: (s.inventory ?? []).reduce((a, i) => a + (i.quantity ?? 0), 0),
            });
          }
        }
        pageToken = data.next_page_token ?? "";
      } while (pageToken);
      return out;
    },

    async fetchOrders(store, since) {
      const out: RemoteOrder[] = [];
      let pageToken = "";
      do {
        const data = await call<{ orders: TtsOrder[]; next_page_token?: string }>(
          "/order/202309/orders/search",
          { ...scoped(store), method: "POST", query: { page_size: 50, ...(pageToken ? { page_token: pageToken } : {}) }, body: { update_time_ge: Math.floor(since.getTime() / 1000) }, retryNetwork: true },
          channel,
        );
        out.push(...(data.orders ?? []).map(toRemote));
        pageToken = data.next_page_token ?? "";
      } while (pageToken);
      return out;
    },

    async updateStock(store, listing, qty) {
      // Only this listing's SKU: every variant has its own stock.
      const skus = await productSkus(store, listing.externalItemId);
      const sku = listing.externalModelId ? skus.find((s) => s.id === listing.externalModelId) : skus.length === 1 ? skus[0] : undefined;
      if (!sku) {
        throw new MarketplaceError(
          channel,
          listing.externalModelId ? `SKU ${listing.externalModelId} tidak ada di produk ${listing.externalItemId}` : `Produk ${listing.externalItemId} punya ${skus.length} varian; impor ulang listing agar tiap varian punya stok sendiri`,
        );
      }
      const warehouseId = sku.inventory?.[0]?.warehouse_id;
      await call(
        `/product/202309/products/${listing.externalItemId}/inventory/update`,
        { ...scoped(store), method: "POST", body: { skus: [{ id: sku.id, inventory: [{ ...(warehouseId ? { warehouse_id: warehouseId } : {}), quantity: qty }] }] }, retryNetwork: true },
        channel,
      );
    },

    async shipOrder(store, order) {
      const detail = await call<{ orders: TtsOrder[] }>("/order/202309/orders", { ...scoped(store), query: { ids: order.externalOrderId } }, channel);
      const remote = detail.orders?.[0];
      // Idempotent: already arranged or handed to the courier on TikTok.
      const mapped = remote ? STATUS_MAP[remote.status] : undefined;
      if (mapped === "ready_to_ship" || mapped === "shipped" || mapped === "completed") return { trackingNo: remote?.tracking_number || null };
      const pkg = remote?.line_items?.find((l) => l.package_id)?.package_id;
      if (!pkg) throw new MarketplaceError(channel, `Package untuk order ${order.externalOrderId} tidak ditemukan`);
      await call(`/fulfillment/202309/packages/${pkg}/ship`, { ...scoped(store), method: "POST", body: { handover_method: "PICKUP" } }, channel);
      const after = await call<{ orders: TtsOrder[] }>("/order/202309/orders", { ...scoped(store), query: { ids: order.externalOrderId } }, channel);
      return { trackingNo: after.orders?.[0]?.tracking_number || null };
    },

    async getTrackingNumber(store, order) {
      const detail = await call<{ orders: TtsOrder[] }>("/order/202309/orders", { ...scoped(store), query: { ids: order.externalOrderId } }, channel);
      return detail.orders?.[0]?.tracking_number || null;
    },
  };
}

export const tiktok = makeAdapter("tiktok");
export const tokopedia = makeAdapter("tokopedia");
