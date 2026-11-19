import type { Channel, Listing, Order, OrderStatus, Store } from "../types";

/** One line of a marketplace order. A variant is identified by item + model (Shopee) or product + SKU (TikTok). */
export type RemoteOrderItem = { externalItemId: string; externalModelId?: string; name: string; qty: number; price: number };

/** Order as returned by a marketplace, normalized to our shape (without internal ids). */
export type RemoteOrder = Omit<Order, "id" | "storeId" | "warehouseId" | "stockReserved" | "stockDeducted" | "items" | "status"> & {
  items: RemoteOrderItem[];
  /**
   * Mapped status. null = keep the order where it is: a pending buyer cancellation (Shopee IN_CANCEL,
   * stock stays reserved) or a status we do not know (`unknownStatus` set; logged, never guessed).
   */
  status: OrderStatus | null;
  /** Raw marketplace status when it is not in the adapter's map. */
  unknownStatus?: string;
  /** Last update time on the marketplace (ISO); the sync cursor follows the newest one received. */
  updatedAt?: string;
};

/** A sellable variant on a marketplace; every variant becomes its own Listing. */
export type RemoteListing = {
  externalItemId: string;
  /** Shopee model_id / TikTok sku_id; absent for a Shopee item without variants. */
  externalModelId?: string;
  title: string;
  /** Seller SKU typed on the marketplace (Shopee model_sku/item_sku, TikTok seller_sku). */
  sellerSku?: string;
  price: number;
  stock: number;
};

export type TokenSet = { accessToken: string; refreshToken: string; /** seconds */ expiresIn: number };

export type AuthResult = TokenSet & {
  /** Every shop the seller authorized; one Store each. */
  shops: { externalShopId: string; name?: string; /** when the marketplace says which channel the shop is (TikTok Shop vs Tokopedia) */ channel?: Channel }[];
  /** Stores sharing one token (one authorization for several shops): refreshed together. */
  authGroup?: string;
};

export interface MarketplaceAdapter {
  channel: Channel;
  /** Refresh this long before the access token expires. */
  refreshMarginMs: number;
  /** URL the seller opens to authorize this app for their shop. */
  authorizeUrl(redirectUrl: string): string;
  /** Exchange the auth code from the redirect for tokens and the authorized shops. */
  exchangeCode(code: string, params: { shopId?: string; mainAccountId?: string }): Promise<AuthResult>;
  /** Get a new access token with the store's refresh token (Shopee rotates the refresh token). */
  refreshToken(store: Store): Promise<TokenSet>;
  /** Every active product variant of the shop. */
  fetchListings(store: Store): Promise<RemoteListing[]>;
  /** Pull orders updated since `since`. */
  fetchOrders(store: Store, since: Date): Promise<RemoteOrder[]>;
  /** Set the sellable stock of one listing (one variant) on the marketplace. */
  updateStock(store: Store, listing: Listing, qty: number): Promise<void>;
  /** Arrange shipment; returns the tracking number if available. Safe to call again for an order already shipped. */
  shipOrder(store: Store, order: Order): Promise<{ trackingNo: string | null }>;
  /** Tracking number of an arranged order, when the order data does not carry it. */
  getTrackingNumber?(store: Store, order: Order): Promise<string | null>;
}

export class MarketplaceError extends Error {
  constructor(public channel: Channel, message: string, public detail?: unknown, /** worth retrying later (timeout, 429/5xx) */ public transient = false) {
    super(`[${channel}] ${message}`);
  }
}
