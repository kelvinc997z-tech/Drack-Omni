export type Channel = "shopee" | "tiktok" | "tokopedia";

export type Store = {
  id: string;
  channel: Channel;
  name: string;
  /** Shop ID on the marketplace (Shopee shop_id / TikTok shop_cipher). */
  externalShopId: string;
  status: "connected" | "expired";
  autoSync: boolean;
  lastSyncAt: string | null;
  /** OAuth tokens (live mode only). */
  accessToken?: string;
  refreshToken?: string;
  tokenExpiresAt?: string;
};

export type Product = {
  sku: string;
  name: string;
  category: string;
  cost: number;
  price: number;
  weightGram: number;
  emoji: string;
  createdAt: string;
};

export type Warehouse = { id: string; name: string; city: string };

export type StockRow = {
  sku: string;
  warehouseId: string;
  onHand: number;
  reserved: number;
};

export type Listing = {
  id: string;
  storeId: string;
  /** Master SKU this listing is mapped to; null = belum di-mapping. */
  sku: string | null;
  externalItemId: string;
  title: string;
  price: number;
  stock: number;
  status: "active" | "inactive";
  lastSyncedAt: string | null;
};

export type OrderStatus =
  | "unpaid"
  | "to_process"
  | "ready_to_ship"
  | "shipped"
  | "completed"
  | "cancelled";

export type OrderItem = {
  listingId: string;
  sku: string | null;
  name: string;
  qty: number;
  price: number;
};

export type Order = {
  id: string;
  storeId: string;
  externalOrderId: string;
  createdAt: string;
  buyerName: string;
  buyerCity: string;
  items: OrderItem[];
  subtotal: number;
  shippingFee: number;
  platformFee: number;
  total: number;
  status: OrderStatus;
  courier: string;
  trackingNo: string | null;
  warehouseId: string;
  /** Stock is reserved (paid, not yet shipped). */
  stockReserved: boolean;
  /** Stock has been deducted from on-hand (shipped). */
  stockDeducted: boolean;
};

export type StockMovement = {
  id: string;
  at: string;
  sku: string;
  warehouseId: string;
  delta: number;
  reason: "initial" | "adjust_in" | "adjust_out" | "opname" | "order_shipped" | "transfer";
  note: string;
};

export type SyncLog = {
  id: string;
  at: string;
  storeId: string | null;
  kind: "orders" | "stock" | "listing" | "store";
  ok: boolean;
  message: string;
};

export type Settings = {
  /** Percent of available stock pushed to marketplaces (100 = semua). */
  stockPushPercent: number;
  lowStockThreshold: number;
  defaultWarehouseId: string;
};

export type DB = {
  version: number;
  stores: Store[];
  products: Product[];
  warehouses: Warehouse[];
  stock: StockRow[];
  listings: Listing[];
  orders: Order[];
  movements: StockMovement[];
  syncLogs: SyncLog[];
  settings: Settings;
};
