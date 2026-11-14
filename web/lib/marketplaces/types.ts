import type { Channel, Listing, Order, Store } from "../types";

/** Order as returned by a marketplace, normalized to our shape (without internal ids). */
export type RemoteOrder = Omit<Order, "id" | "storeId" | "warehouseId" | "stockReserved" | "stockDeducted" | "items"> & {
  items: { externalItemId: string; name: string; qty: number; price: number }[];
};

export interface MarketplaceAdapter {
  channel: Channel;
  /** URL the seller opens to authorize this app for their shop. */
  authorizeUrl(redirectUrl: string): string;
  /** Exchange the auth code from the redirect for tokens. */
  exchangeCode(code: string, shopId?: string): Promise<{ accessToken: string; refreshToken: string; expiresIn: number; externalShopId: string }>;
  /** Pull orders updated since `since`. */
  fetchOrders(store: Store, since: Date): Promise<RemoteOrder[]>;
  /** Set the sellable stock of a listing on the marketplace. */
  updateStock(store: Store, listing: Listing, qty: number): Promise<void>;
  /** Arrange shipment; returns the tracking number if available. */
  shipOrder(store: Store, order: Order): Promise<{ trackingNo: string | null }>;
}

export class MarketplaceError extends Error {
  constructor(public channel: Channel, message: string, public detail?: unknown) {
    super(`[${channel}] ${message}`);
  }
}
