import "server-only";
import crypto from "node:crypto";
import type { Order, OrderStatus } from "../types";
import { MarketplaceError, type MarketplaceAdapter, type RemoteOrder } from "./types";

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

async function call<T>(
  path: string,
  opts: { method?: "GET" | "POST"; query?: Record<string, string | number>; body?: unknown; accessToken?: string; shopId?: number } = {},
): Promise<T> {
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

  const res = await fetch(`${HOST}${path}?${params}`, {
    method: opts.method ?? "GET",
    headers: { "Content-Type": "application/json" },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  const json = (await res.json()) as { error?: string; message?: string } & T;
  if (!res.ok || json.error) throw new MarketplaceError("shopee", json.message || json.error || res.statusText, json);
  return json;
}

const STATUS_MAP: Record<string, OrderStatus> = {
  UNPAID: "unpaid",
  READY_TO_SHIP: "to_process",
  PROCESSED: "ready_to_ship",
  RETRY_SHIP: "ready_to_ship",
  SHIPPED: "shipped",
  TO_CONFIRM_RECEIVE: "shipped",
  COMPLETED: "completed",
  IN_CANCEL: "cancelled",
  CANCELLED: "cancelled",
  TO_RETURN: "cancelled",
};

type ShopeeOrderDetail = {
  order_sn: string;
  order_status: string;
  create_time: number;
  buyer_username?: string;
  recipient_address?: { name?: string; city?: string };
  total_amount: number;
  estimated_shipping_fee?: number;
  shipping_carrier?: string;
  item_list: { item_id: number; model_id?: number; item_name: string; model_quantity_purchased: number; model_discounted_price: number }[];
};

function toRemote(o: ShopeeOrderDetail): RemoteOrder {
  const items = o.item_list.map((i) => ({
    externalItemId: String(i.item_id),
    name: i.item_name,
    qty: i.model_quantity_purchased,
    price: i.model_discounted_price,
  }));
  const subtotal = items.reduce((s, i) => s + i.qty * i.price, 0);
  const shippingFee = o.estimated_shipping_fee ?? 0;
  return {
    externalOrderId: o.order_sn,
    createdAt: new Date(o.create_time * 1000).toISOString(),
    buyerName: o.recipient_address?.name ?? o.buyer_username ?? "-",
    buyerCity: o.recipient_address?.city ?? "-",
    items,
    subtotal,
    shippingFee,
    platformFee: 0,
    total: o.total_amount,
    status: STATUS_MAP[o.order_status] ?? "to_process",
    courier: o.shipping_carrier ?? "-",
    trackingNo: null,
  };
}

export const shopee: MarketplaceAdapter = {
  channel: "shopee",

  authorizeUrl(redirectUrl) {
    const { partnerId, partnerKey } = creds();
    const path = "/api/v2/shop/auth_partner";
    const timestamp = Math.floor(Date.now() / 1000);
    const sign = shopeeSign(partnerKey, `${partnerId}${path}${timestamp}`);
    const q = new URLSearchParams({ partner_id: String(partnerId), timestamp: String(timestamp), sign, redirect: redirectUrl });
    return `${HOST}${path}?${q}`;
  },

  async exchangeCode(code, shopId) {
    const { partnerId } = creds();
    const r = await call<{ access_token: string; refresh_token: string; expire_in: number }>("/api/v2/auth/token/get", {
      method: "POST",
      body: { code, shop_id: Number(shopId), partner_id: partnerId },
    });
    return { accessToken: r.access_token, refreshToken: r.refresh_token, expiresIn: r.expire_in, externalShopId: String(shopId) };
  },

  async fetchOrders(store, since) {
    const auth = { accessToken: store.accessToken, shopId: Number(store.externalShopId) };
    const sns: string[] = [];
    let cursor = "";
    const timeFrom = Math.floor(since.getTime() / 1000);
    // Shopee limits the window to 15 days.
    const timeTo = Math.min(Math.floor(Date.now() / 1000), timeFrom + 15 * 86400);
    do {
      const r = await call<{ response: { order_list: { order_sn: string }[]; more: boolean; next_cursor: string } }>(
        "/api/v2/order/get_order_list",
        { ...auth, query: { time_range_field: "update_time", time_from: timeFrom, time_to: timeTo, page_size: 100, cursor } },
      );
      sns.push(...r.response.order_list.map((o) => o.order_sn));
      cursor = r.response.more ? r.response.next_cursor : "";
    } while (cursor);

    const out: RemoteOrder[] = [];
    for (let i = 0; i < sns.length; i += 50) {
      const r = await call<{ response: { order_list: ShopeeOrderDetail[] } }>("/api/v2/order/get_order_detail", {
        ...auth,
        query: {
          order_sn_list: sns.slice(i, i + 50).join(","),
          response_optional_fields: "buyer_username,recipient_address,item_list,total_amount,estimated_shipping_fee,shipping_carrier",
        },
      });
      out.push(...r.response.order_list.map(toRemote));
    }
    return out;
  },

  async updateStock(store, listing, qty) {
    await call("/api/v2/product/update_stock", {
      method: "POST",
      accessToken: store.accessToken,
      shopId: Number(store.externalShopId),
      body: { item_id: Number(listing.externalItemId), stock_list: [{ model_id: 0, seller_stock: [{ stock: qty }] }] },
    });
  },

  async shipOrder(store, order: Order) {
    const auth = { accessToken: store.accessToken, shopId: Number(store.externalShopId) };
    // Pickup by courier using the first available address/time slot.
    const param = await call<{ response: { pickup?: { address_list: { address_id: number; time_slot_list: { pickup_time_id: string }[] }[] } } }>(
      "/api/v2/logistics/get_shipping_parameter",
      { ...auth, query: { order_sn: order.externalOrderId } },
    );
    const addr = param.response.pickup?.address_list?.[0];
    await call("/api/v2/logistics/ship_order", {
      ...auth,
      method: "POST",
      body: addr
        ? { order_sn: order.externalOrderId, pickup: { address_id: addr.address_id, pickup_time_id: addr.time_slot_list[0]?.pickup_time_id } }
        : { order_sn: order.externalOrderId, dropoff: {} },
    });
    const t = await call<{ response: { tracking_number?: string } }>("/api/v2/logistics/get_tracking_number", {
      ...auth,
      query: { order_sn: order.externalOrderId },
    });
    return { trackingNo: t.response.tracking_number || null };
  },
};
