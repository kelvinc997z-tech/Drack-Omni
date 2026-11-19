import "server-only";
import crypto from "node:crypto";
import type { Order, OrderStatus, Store } from "../types";
import { requestJson } from "./http";
import { MarketplaceError, type MarketplaceAdapter, type RemoteListing, type RemoteOrder } from "./types";

/**
 * Shopee Open Platform v2 client.
 * Docs: https://open.shopee.com/documents  (Auth, Order, Product, Logistics modules)
 *
 * Env:
 *   SHOPEE_PARTNER_ID, SHOPEE_PARTNER_KEY
 *   SHOPEE_HOST (default https://partner.shopeemobile.com,
 *                sandbox: https://partner.test-stable.shopeemobile.com)
 */
const HOST = process.env.SHOPEE_HOST ?? "https://partner.shopeemobile.com";
const DAY = 86400;

function creds() {
  const partnerId = process.env.SHOPEE_PARTNER_ID;
  const partnerKey = process.env.SHOPEE_PARTNER_KEY;
  if (!partnerId || !partnerKey) throw new MarketplaceError("shopee", "SHOPEE_PARTNER_ID / SHOPEE_PARTNER_KEY belum di-set");
  return { partnerId: Number(partnerId), partnerKey };
}

/**
 * Shopee signature: HMAC-SHA256(partner_key, partner_id + path + timestamp [+ access_token + shop_id]) as hex.
 * Public APIs (auth) omit access_token/shop_id.
 */
export function shopeeSign(partnerKey: string, base: string) {
  return crypto.createHmac("sha256", partnerKey).update(base).digest("hex");
}

type Auth = { accessToken?: string; shopId?: number };

async function call<T>(path: string, opts: Auth & { method?: "GET" | "POST"; query?: Record<string, string | number>; body?: unknown; retryNetwork?: boolean } = {}): Promise<T> {
  const { partnerId, partnerKey } = creds();
  const timestamp = Math.floor(Date.now() / 1000);
  const base = `${partnerId}${path}${timestamp}${opts.accessToken ?? ""}${opts.shopId ?? ""}`;
  const params = new URLSearchParams({
    partner_id: String(partnerId),
    timestamp: String(timestamp),
    sign: shopeeSign(partnerKey, base),
  });
  if (opts.accessToken) params.set("access_token", opts.accessToken);
  if (opts.shopId) params.set("shop_id", String(opts.shopId));
  for (const [k, v] of Object.entries(opts.query ?? {})) params.set(k, String(v));

  const { res, json } = await requestJson(
    "shopee",
    `${HOST}${path}?${params}`,
    { method: opts.method ?? "GET", headers: { "Content-Type": "application/json" }, body: opts.body ? JSON.stringify(opts.body) : undefined },
    { retryNetwork: opts.retryNetwork },
  );
  const j = (json ?? {}) as { error?: string; message?: string } & T;
  if (!res.ok || j.error) throw new MarketplaceError("shopee", j.message || j.error || res.statusText || `HTTP ${res.status}`, j);
  return j;
}

const auth = (store: Store): Auth => ({ accessToken: store.accessToken, shopId: Number(store.externalShopId) });

// IN_CANCEL (buyer asked to cancel, seller has not answered) maps to null: the order keeps its
// current status and reservation until Shopee reports CANCELLED or the request is rejected.
const STATUS_MAP: Record<string, OrderStatus | null> = {
  UNPAID: "unpaid",
  READY_TO_SHIP: "to_process",
  PROCESSED: "ready_to_ship",
  RETRY_SHIP: "ready_to_ship",
  SHIPPED: "shipped",
  TO_CONFIRM_RECEIVE: "shipped",
  COMPLETED: "completed",
  IN_CANCEL: null,
  CANCELLED: "cancelled",
  TO_RETURN: "cancelled",
};

/** Remote statuses meaning shipment is already arranged: ship_order must not be called again. */
const ARRANGED = new Set(["PROCESSED", "RETRY_SHIP", "SHIPPED", "TO_CONFIRM_RECEIVE", "COMPLETED"]);

type ShopeeOrderDetail = {
  order_sn: string;
  order_status: string;
  create_time: number;
  update_time?: number;
  buyer_username?: string;
  recipient_address?: { name?: string; city?: string };
  total_amount: number;
  estimated_shipping_fee?: number;
  shipping_carrier?: string;
  item_list: { item_id: number; model_id?: number; item_name: string; model_name?: string; model_quantity_purchased: number; model_discounted_price: number }[];
};

function toRemote(o: ShopeeOrderDetail): RemoteOrder {
  const items = (o.item_list ?? []).map((i) => ({
    externalItemId: String(i.item_id),
    ...(i.model_id ? { externalModelId: String(i.model_id) } : {}),
    name: i.model_name ? `${i.item_name} - ${i.model_name}` : i.item_name,
    qty: i.model_quantity_purchased,
    price: i.model_discounted_price,
  }));
  const subtotal = items.reduce((s, i) => s + i.qty * i.price, 0);
  const shippingFee = o.estimated_shipping_fee ?? 0;
  const known = Object.hasOwn(STATUS_MAP, o.order_status);
  return {
    externalOrderId: o.order_sn,
    createdAt: new Date(o.create_time * 1000).toISOString(),
    ...(o.update_time ? { updatedAt: new Date(o.update_time * 1000).toISOString() } : {}),
    buyerName: o.recipient_address?.name ?? o.buyer_username ?? "-",
    buyerCity: o.recipient_address?.city ?? "-",
    items,
    subtotal,
    shippingFee,
    platformFee: 0,
    total: o.total_amount,
    status: known ? STATUS_MAP[o.order_status] : null,
    ...(known ? {} : { unknownStatus: o.order_status }),
    courier: o.shipping_carrier ?? "-",
    trackingNo: null,
  };
}

async function remoteStatus(store: Store, orderSn: string) {
  const r = await call<{ response: { order_list: { order_sn: string; order_status: string }[] } }>("/api/v2/order/get_order_detail", { ...auth(store), query: { order_sn_list: orderSn } });
  return r.response?.order_list?.[0]?.order_status ?? null;
}

async function trackingNumber(store: Store, orderSn: string) {
  const t = await call<{ response: { tracking_number?: string } }>("/api/v2/logistics/get_tracking_number", { ...auth(store), query: { order_sn: orderSn } });
  return t.response?.tracking_number || null;
}

type PriceInfo = { current_price?: number; original_price?: number }[];
type StockInfo = { summary_info?: { total_available_stock?: number } };

export const shopee: MarketplaceAdapter = {
  channel: "shopee",
  // Access tokens live 4 hours.
  refreshMarginMs: 30 * 60 * 1000,

  authorizeUrl(redirectUrl) {
    const { partnerId, partnerKey } = creds();
    const path = "/api/v2/shop/auth_partner";
    const timestamp = Math.floor(Date.now() / 1000);
    const sign = shopeeSign(partnerKey, `${partnerId}${path}${timestamp}`);
    const q = new URLSearchParams({ partner_id: String(partnerId), timestamp: String(timestamp), sign, redirect: redirectUrl });
    return `${HOST}${path}?${q}`;
  },

  async exchangeCode(code, { shopId, mainAccountId }) {
    const { partnerId } = creds();
    if (!shopId && !mainAccountId) throw new MarketplaceError("shopee", "shop_id atau main_account_id tidak ada di callback");
    // A main (merchant) account authorizes several shops at once and gets one token for all of them.
    const r = await call<{ access_token: string; refresh_token: string; expire_in: number; shop_id_list?: number[] }>("/api/v2/auth/token/get", {
      method: "POST",
      body: mainAccountId ? { code, main_account_id: Number(mainAccountId), partner_id: partnerId } : { code, shop_id: Number(shopId), partner_id: partnerId },
      retryNetwork: false,
    });
    const ids = mainAccountId ? (r.shop_id_list ?? []).map(String) : [String(shopId)];
    if (!ids.length) throw new MarketplaceError("shopee", "Akun utama tidak mengotorisasi satu toko pun");
    const shops: { externalShopId: string; name?: string }[] = [];
    for (const id of ids) {
      let name: string | undefined;
      try {
        const info = await call<{ shop_name?: string; response?: { shop_name?: string } }>("/api/v2/shop/get_shop_info", { accessToken: r.access_token, shopId: Number(id) });
        name = info.shop_name ?? info.response?.shop_name;
      } catch {
        // The name is cosmetic; the store is still created as "shopee <id>".
      }
      shops.push({ externalShopId: id, ...(name ? { name } : {}) });
    }
    return { accessToken: r.access_token, refreshToken: r.refresh_token, expiresIn: r.expire_in, shops };
  },

  async refreshToken(store) {
    const { partnerId } = creds();
    if (!store.refreshToken) throw new MarketplaceError("shopee", "Refresh token tidak ada");
    // The refresh token rotates: the response's refresh_token replaces the old one, which stops working.
    const r = await call<{ access_token: string; refresh_token: string; expire_in: number }>("/api/v2/auth/access_token/get", {
      method: "POST",
      body: { refresh_token: store.refreshToken, partner_id: partnerId, shop_id: Number(store.externalShopId) },
      retryNetwork: false,
    });
    return { accessToken: r.access_token, refreshToken: r.refresh_token, expiresIn: r.expire_in };
  },

  async fetchListings(store) {
    const ids: number[] = [];
    let offset = 0;
    for (;;) {
      const r = await call<{ response: { item?: { item_id: number }[]; has_next_page?: boolean; next_offset?: number } }>("/api/v2/product/get_item_list", {
        ...auth(store),
        query: { offset, page_size: 100, item_status: "NORMAL" },
      });
      ids.push(...(r.response?.item ?? []).map((i) => i.item_id));
      if (!r.response?.has_next_page || r.response.next_offset === undefined || r.response.next_offset <= offset) break;
      offset = r.response.next_offset;
    }

    const out: RemoteListing[] = [];
    for (let i = 0; i < ids.length; i += 50) {
      const r = await call<{ response: { item_list?: { item_id: number; item_name: string; item_sku?: string; has_model?: boolean; price_info?: PriceInfo; stock_info_v2?: StockInfo }[] } }>(
        "/api/v2/product/get_item_base_info",
        { ...auth(store), query: { item_id_list: ids.slice(i, i + 50).join(",") } },
      );
      for (const item of r.response?.item_list ?? []) {
        if (!item.has_model) {
          out.push({
            externalItemId: String(item.item_id),
            title: item.item_name,
            ...(item.item_sku ? { sellerSku: item.item_sku } : {}),
            price: item.price_info?.[0]?.current_price ?? 0,
            stock: item.stock_info_v2?.summary_info?.total_available_stock ?? 0,
          });
          continue;
        }
        const m = await call<{ response: { tier_variation?: { option_list?: { option: string }[] }[]; model?: { model_id: number; model_sku?: string; tier_index?: number[]; price_info?: PriceInfo; stock_info_v2?: StockInfo }[] } }>(
          "/api/v2/product/get_model_list",
          { ...auth(store), query: { item_id: item.item_id } },
        );
        const tiers = m.response?.tier_variation ?? [];
        for (const model of m.response?.model ?? []) {
          const options = (model.tier_index ?? []).map((idx, t) => tiers[t]?.option_list?.[idx]?.option).filter(Boolean);
          out.push({
            externalItemId: String(item.item_id),
            externalModelId: String(model.model_id),
            title: options.length ? `${item.item_name} - ${options.join(", ")}` : item.item_name,
            ...(model.model_sku ? { sellerSku: model.model_sku } : {}),
            price: model.price_info?.[0]?.current_price ?? 0,
            stock: model.stock_info_v2?.summary_info?.total_available_stock ?? 0,
          });
        }
      }
    }
    return out;
  },

  async fetchOrders(store, since) {
    const sns: string[] = [];
    const now = Math.floor(Date.now() / 1000);
    let from = Math.floor(since.getTime() / 1000);
    // Shopee limits one query to a 15-day window: walk the windows from `since` up to now.
    do {
      const to = Math.min(now, from + 15 * DAY);
      let cursor = "";
      do {
        const r = await call<{ response: { order_list: { order_sn: string }[]; more: boolean; next_cursor: string } }>("/api/v2/order/get_order_list", {
          ...auth(store),
          query: { time_range_field: "update_time", time_from: from, time_to: to, page_size: 100, cursor },
        });
        for (const o of r.response?.order_list ?? []) if (!sns.includes(o.order_sn)) sns.push(o.order_sn);
        cursor = r.response?.more ? r.response.next_cursor : "";
      } while (cursor);
      from = to;
    } while (from < now);

    const out: RemoteOrder[] = [];
    for (let i = 0; i < sns.length; i += 50) {
      const r = await call<{ response: { order_list: ShopeeOrderDetail[] } }>("/api/v2/order/get_order_detail", {
        ...auth(store),
        query: {
          order_sn_list: sns.slice(i, i + 50).join(","),
          response_optional_fields: "buyer_username,recipient_address,item_list,total_amount,estimated_shipping_fee,shipping_carrier",
        },
      });
      out.push(...(r.response?.order_list ?? []).map(toRemote));
    }
    return out;
  },

  async updateStock(store, listing, qty) {
    await call("/api/v2/product/update_stock", {
      ...auth(store),
      method: "POST",
      // model_id 0 = an item without variants.
      body: { item_id: Number(listing.externalItemId), stock_list: [{ model_id: Number(listing.externalModelId ?? 0), seller_stock: [{ stock: qty }] }] },
      // Setting an absolute quantity is idempotent, so a timed-out attempt may be repeated.
      retryNetwork: true,
    });
  },

  async shipOrder(store, order: Order) {
    const sn = order.externalOrderId;
    // Idempotent: an order already arranged on Shopee (from Seller Centre, or an earlier attempt whose
    // response was lost) only needs its tracking number.
    const before = await remoteStatus(store, sn);
    if (!before || !ARRANGED.has(before)) {
      if (before && before !== "READY_TO_SHIP") throw new MarketplaceError("shopee", `Pesanan ${sn} berstatus ${before} di Shopee, tidak bisa diatur pengirimannya`);
      // Pickup by courier using the first available address/time slot.
      const param = await call<{ response: { pickup?: { address_list: { address_id: number; time_slot_list: { pickup_time_id: string }[] }[] } } }>(
        "/api/v2/logistics/get_shipping_parameter",
        { ...auth(store), query: { order_sn: sn } },
      );
      const addr = param.response?.pickup?.address_list?.[0];
      try {
        await call("/api/v2/logistics/ship_order", {
          ...auth(store),
          method: "POST",
          body: addr ? { order_sn: sn, pickup: { address_id: addr.address_id, pickup_time_id: addr.time_slot_list[0]?.pickup_time_id } } : { order_sn: sn, dropoff: {} },
        });
      } catch (e) {
        const after = await remoteStatus(store, sn).catch(() => null);
        if (!after || !ARRANGED.has(after)) throw e;
      }
    }
    // The tracking number can lag a few minutes behind ship_order; the sync fetches it later (getTrackingNumber).
    return { trackingNo: await trackingNumber(store, sn).catch(() => null) };
  },

  async getTrackingNumber(store, order) {
    return trackingNumber(store, order.externalOrderId);
  },
};
