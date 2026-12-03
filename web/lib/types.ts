import type { AiState } from "./ai/types";
import type { ApprovalActor, PoApproval, PurchaseApprovalSettings } from "./approvals";
import type { TeamState } from "./team/types";
import type { OrderSales, SalesState } from "./sales/types";

export type Channel = "shopee" | "tiktok" | "tokopedia";

export type Store = {
  id: string;
  channel: Channel;
  name: string;
  /** Shop ID on the marketplace (Shopee shop_id / TikTok shop_cipher). */
  externalShopId: string;
  /** expired = the token could not be refreshed: the seller must reconnect ("Sambungkan ulang"). */
  status: "connected" | "expired";
  autoSync: boolean;
  lastSyncAt: string | null;
  /**
   * OAuth tokens (live mode only), encrypted at rest (lib/token-crypto.ts). Server-only: never pass a
   * Store with these fields to a client component.
   */
  accessToken?: string;
  refreshToken?: string;
  tokenExpiresAt?: string;
  /** Stores authorized together and sharing one token (TikTok seller token); refreshed together. */
  authGroup?: string;
  /** Last token refresh error, shown next to "Sambungkan ulang". */
  tokenError?: string;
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
  /** Variant group this SKU belongs to (see VariantGroup). Absent = single-SKU product. */
  groupId?: string;
  /** Option values of this variant, keyed by option name (e.g. { Ukuran: "M" }). */
  options?: Record<string, string>;
  /** Bundle/kit: components consumed per unit sold. A bundle has no stock rows of its own. */
  bundle?: BundleComponent[];
  /** Barcode (EAN/UPC) for scanning during stocktake. */
  barcode?: string;
  // ---- Inventory extensions (optional, defaulted on read; see lib/inventory/uom.ts, lots.ts, dropship.ts) ----
  /** Base unit name; absent = "pcs". Stock, HPP and order quantities are always in this unit. */
  unit?: string;
  /** Purchase units with their size in base units (karton = 24). The first one is the default for restock. */
  purchaseUnits?: PurchaseUnit[];
  /** Track batch/lot and expiry date per warehouse ("Lacak batch & kedaluwarsa"). */
  trackLots?: boolean;
  /** Sold as dropship: the supplier ships, own stock is never reserved or deducted. */
  dropship?: DropshipSetting;
  /** Barcode symbology; absent = detected from the digits (EAN-13 / UPC-A, else Code 128). */
  barcodeType?: BarcodeType;
};

export type PurchaseUnit = { name: string; factor: number };
export type BarcodeType = "ean13" | "upca" | "code128";
export type DropshipSetting = {
  supplierId: string;
  /** Quantity pushed to marketplaces for this SKU (own stock is not used). */
  qty: number;
  /** Who gave the quantity: typed by the seller, or declared by the supplier (stok pemasok). */
  source: "manual" | "supplier";
  updatedAt: string;
};

export type BundleComponent = { sku: string; qty: number };

export type VariantGroup = {
  id: string;
  name: string;
  category: string;
  /** SKU prefix used when generating variant SKUs. */
  baseSku: string;
  options: { name: string; values: string[] }[];
  createdAt: string;
};

export type Supplier = {
  id: string;
  name: string;
  contact: string;
  phone: string;
  email: string;
  leadTimeDays: number;
  /** SKUs this supplier is the preferred source for (used by restock suggestions). */
  skus: string[];
  note: string;
  createdAt: string;
  // ---- Extended profile, payables and prices (all optional so older data keeps loading) ----
  address?: string;
  city?: string;
  bankName?: string;
  bankAccount?: string;
  bankHolder?: string;
  /** Digits only, 15 or 16. */
  npwp?: string;
  /** Payment terms in days after the goods arrive (0 = cash on delivery). */
  paymentTermsDays?: number;
  /** WhatsApp number as entered (validated as an Indonesian mobile number). */
  whatsapp?: string;
  /** Agreed purchase prices (price list). */
  prices?: SupplierPrice[];
  /** Unit cost of the latest receipt per SKU, updated when a PO from this supplier is received. */
  lastPrices?: SupplierLastPrice[];
};

export type SupplierPrice = { sku: string; unitCost: number; /** Minimum order quantity, if the supplier has one. */ minQty?: number; updatedAt: string };
export type SupplierLastPrice = { sku: string; unitCost: number; at: string; poId: string };

export type SupplierPaymentMethod = "transfer" | "cash" | "other";

/** Money paid to a supplier against one PO (DP, installment, settlement), or a refund back from them. */
export type SupplierPayment = {
  id: string;
  /** YYYY-MM-DD (Asia/Jakarta). */
  date: string;
  amount: number;
  method: SupplierPaymentMethod;
  reference: string;
  note: string;
  /** "refund": money the supplier returned (cancelled or overpaid PO). Absent = payment. */
  kind?: "refund";
  createdAt: string;
  createdBy: string;
};

export type PurchaseOrderStatus = "draft" | "ordered" | "partial" | "received" | "cancelled";

export type PurchaseOrderLine = {
  sku: string;
  /** Always in base units. */
  qty: number;
  /** Per base unit (may carry decimals when bought per karton). */
  unitCost: number;
  receivedQty: number;
  /** Purchase unit the line was ordered in (display and print only; qty stays in base units). */
  uom?: string;
  uomFactor?: number;
  /** Price per purchase unit as typed, so the karton price prints without rounding noise. */
  packCost?: number;
  /** Dropship PO: the sales order this line ships to. */
  orderId?: string;
};

export type PurchaseReceipt = {
  id: string;
  at: string;
  warehouseId: string;
  note: string;
  lines: { sku: string; qty: number; unitCost: number; /** Lot-tracked SKUs: lot received. */ lotNo?: string; expiry?: string | null }[];
  /** Dropship: shipped by the supplier straight to the buyer (no stock moved). */
  dropship?: { orderId: string; trackingNo: string; courier: string };
};

export type PurchaseOrder = {
  id: string;
  number: string;
  supplierId: string;
  warehouseId: string;
  status: PurchaseOrderStatus;
  createdAt: string;
  orderedAt: string | null;
  expectedAt: string | null;
  closedAt: string | null;
  note: string;
  lines: PurchaseOrderLine[];
  receipts: PurchaseReceipt[];
  // ---- Optional (older POs have none) ----
  /** When the PO was sent to the supplier (WhatsApp, email, or marked by hand when placing). */
  sentAt?: string | null;
  sentVia?: "whatsapp" | "email" | "manual";
  /** Supplier payment terms frozen when the PO is placed. */
  termsDays?: number;
  payments?: SupplierPayment[];
  /** Who created the PO (set by the create actions; older POs have none). */
  createdBy?: ApprovalActor;
  /** Purchase approval (lib/approvals.ts); absent while approvals are off or never requested. */
  approval?: PoApproval;
  /** Dropship PO: sales orders it ships (lines carry orderId). Never received into own stock. */
  dropship?: { orderIds: string[] };
  /** PPN masukan: unit costs include PPN at this percent (lib/sales/tax.ts). Absent = no PPN. */
  ppnRate?: number;
  /** Supplier's tax invoice number (faktur pajak masukan). */
  taxInvoiceNo?: string;
};

export type StocktakeLine = {
  sku: string;
  /** on-hand when the session was opened */
  snapshot: number;
  counted: number | null;
  /** Lot-tracked SKUs: count per lot; `counted` is then derived from these. */
  lots?: { lotNo: string; expiry: string | null; snapshot: number; counted: number | null }[];
};

export type Stocktake = {
  id: string;
  number: string;
  warehouseId: string;
  status: "counting" | "posted" | "cancelled";
  createdAt: string;
  postedAt: string | null;
  note: string;
  lines: StocktakeLine[];
};

/** Rack/bin location of a SKU in a warehouse (e.g. A-01-03). */
export type BinLocation = { sku: string; warehouseId: string; code: string };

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
  /** Variant on the marketplace: Shopee model_id / TikTok sku_id. Absent for an item without variants. */
  externalModelId?: string;
  /** Seller SKU on the marketplace (auto-mapping matches it against master SKUs). */
  sellerSku?: string;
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
  /** Bundle components per unit, frozen when stock is first reserved (bundle SKUs only). */
  components?: BundleComponent[];
  /** Dropship line: supplier id, frozen when the order is first reserved. Own stock is not touched. */
  dropship?: string;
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
  // ---- Fulfilment (all optional so older db.json files keep loading) ----
  /** "manual" = created in the ERP (WhatsApp, Instagram, offline); storeId is MANUAL_STORE_ID. Missing = marketplace. */
  source?: "manual";
  salesChannel?: ManualSalesChannel;
  buyerPhone?: string;
  buyerAddress?: string;
  paymentStatus?: PaymentStatus;
  /** OrderTag ids. */
  tags?: string[];
  notes?: OrderNote[];
  /** Set when the packing station verified every item. */
  packedAt?: string;
  /** Set on in-store POS sales (a manual "offline" order completed at checkout). */
  pos?: PosSale;
  /** Lots that left the warehouse when the order shipped (FEFO), for lot-tracked SKUs. */
  lotPicks?: LotPick[];
  /** Customer, discounts, loyalty and PPN (lib/sales). Absent on marketplace and older orders. */
  sales?: OrderSales;
};

export type LotPick = { sku: string; lotNo: string; expiry: string | null; qty: number };

// ---- Finance & POS (all optional on DB, defaulted on read in lib/finance/store.ts) ----

export type PaymentMethod = "cash" | "qris" | "transfer" | "card";

export type PosSale = {
  receiptNo: string;
  cashier: string;
  payment: PaymentMethod;
  /** Gross item total before the cart discount. */
  gross: number;
  discount: number;
  cashReceived: number;
  change: number;
};

export type PayoutFees = {
  commission: number;
  service: number;
  shippingSubsidy: number;
  sellerVoucher: number;
  transaction: number;
  tax: number;
};

export type PayoutStatus = "pending" | "settled" | "mismatch";

export type Payout = {
  id: string;
  orderId: string;
  storeId: string;
  /** Order subtotal the fees are charged against. */
  gross: number;
  fees: PayoutFees;
  expected: number;
  actual: number | null;
  status: PayoutStatus;
  createdAt: string;
  settledAt: string | null;
  note: string;
  /** A mismatch the seller reviewed and accepted (the difference stays visible). */
  resolved?: boolean;
};

export type ExpenseCategory = "gaji" | "sewa" | "iklan" | "packaging" | "logistik" | "utilitas" | "lainnya";

export type Expense = {
  id: string;
  /** YYYY-MM-DD (Asia/Jakarta). */
  date: string;
  category: ExpenseCategory;
  amount: number;
  note: string;
  storeId: string | null;
  createdAt: string;
  createdBy: string;
  /** Set when the expense was created by marking a payroll run paid (lib/team/payroll.ts). */
  payrollRunId?: string;
};

export type ManualSalesChannel = "whatsapp" | "instagram" | "offline" | "website" | "lainnya";
export type PaymentStatus = "paid" | "unpaid" | "cod";

export type OrderNote = { id: string; at: string; author: string; text: string };

export type TagColor = "primary" | "success" | "warning" | "danger" | "info" | "neutral";
export type OrderTag = { id: string; name: string; color: TagColor };

export type ReturnStatus = "requested" | "received" | "completed" | "rejected";
export type ReturnCondition = "sellable" | "damaged";
export type ReturnItem = {
  /** Index of the line in Order.items. */
  line: number;
  sku: string | null;
  name: string;
  qty: number;
  price: number;
  condition: ReturnCondition;
};
export type ReturnRequest = {
  id: string;
  /** Human-facing number, e.g. RT-261118-001. */
  number: string;
  orderId: string;
  createdAt: string;
  status: ReturnStatus;
  reason: string;
  note: string;
  items: ReturnItem[];
  refundAmount: number;
  /** Warehouse that receives the goods (the order's warehouse). */
  warehouseId: string;
  receivedAt?: string;
  closedAt?: string;
};

export type PickWave = {
  id: string;
  number: string;
  createdAt: string;
  orderIds: string[];
  status: "open" | "picked";
  /** Pick-list line keys (`warehouseId|sku`) already taken from the shelf. */
  pickedLines: string[];
  pickedAt?: string;
};

export type StockMovement = {
  id: string;
  at: string;
  sku: string;
  warehouseId: string;
  delta: number;
  reason: "initial" | "adjust_in" | "adjust_out" | "opname" | "order_shipped" | "transfer" | "return" | "purchase_in" | "landed_cost" | "production";
  note: string;
  /** Lot-tracked SKUs: lot(s) moved. */
  lotNo?: string;
  /** Valuation movements (landed cost): change in stock value in rupiah, delta is 0. */
  valueDelta?: number;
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
  /** Seller name printed on invoices for manual orders. */
  businessName?: string;
  /** What a PO owes the supplier: the value received so far (default) or the full ordered value. */
  payableBasis?: "received" | "ordered";
  /** Purchase approval rules (lib/approvals.ts). Absent = off. */
  purchaseApproval?: PurchaseApprovalSettings;
  /** Digits that start internal EAN-13 barcodes (default "200", the GS1 in-store range). */
  barcodePrefix?: string;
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
  // Fulfilment collections: optional, defaulted on read (see lib/fulfilment/store.ts).
  returns?: ReturnRequest[];
  waves?: PickWave[];
  orderTags?: OrderTag[];
  // Inventory & purchasing: optional, defaulted on read (see lib/inventory/store.ts).
  variantGroups?: VariantGroup[];
  suppliers?: Supplier[];
  purchaseOrders?: PurchaseOrder[];
  stocktakes?: Stocktake[];
  bins?: BinLocation[];
  // Finance: optional, defaulted on read (see lib/finance/store.ts).
  payouts?: Payout[];
  expenses?: Expense[];
  // AI results, audit log and usage counters: optional (see lib/ai/store.ts).
  ai?: AiState;
  // Team attendance and payroll: optional (see lib/team/store.ts).
  team?: TeamState;
  // Lots, landed costs, reorder rules, BoMs and production: optional (see lib/inventory/*).
  lots?: StockLot[];
  landedCosts?: LandedCost[];
  reorderRules?: ReorderRule[];
  boms?: Bom[];
  productions?: ProductionOrder[];
  // Customers, loyalty, pricelists, quotes, invoices, PPN, repairs: optional (see lib/sales/store.ts).
  sales?: SalesState;
};

// ---- Lots / expiry (lib/inventory/lots.ts) ----

/** Quantity of one lot of a SKU in one warehouse. Identity: sku + warehouseId + lotNo. */
export type StockLot = {
  sku: string;
  warehouseId: string;
  lotNo: string;
  /** YYYY-MM-DD; null = unknown (stock that existed before tracking was switched on). */
  expiry: string | null;
  qty: number;
  receivedAt: string;
  /** Marked expired or unsellable by hand before its date (recall, damage). */
  expiredAt?: string;
};

// ---- Landed costs (lib/inventory/landed-costs.ts) ----

export type LandedCostKind = "freight" | "duty" | "other";
export type LandedCostMethod = "value" | "quantity" | "weight";
export type LandedCostAllocation = {
  poId: string;
  sku: string;
  qty: number;
  basis: number;
  amount: number;
  costBefore: number;
  costAfter: number;
  /** On-hand (all warehouses) the amount was spread over; 0 = everything was sold, HPP unchanged. */
  onHand: number;
};
export type LandedCost = {
  id: string;
  number: string;
  /** YYYY-MM-DD */
  date: string;
  status: "draft" | "posted";
  poIds: string[];
  method: LandedCostMethod;
  lines: { kind: LandedCostKind; label: string; amount: number }[];
  /** Vendor billed for these costs (a supplier); null = paid directly, no payable. */
  vendorId: string | null;
  termsDays?: number;
  note: string;
  createdAt: string;
  createdBy: string;
  postedAt?: string;
  allocations?: LandedCostAllocation[];
  payments?: SupplierPayment[];
};

// ---- Reorder rules (lib/inventory/reorder.ts) ----

export type ReorderRule = { sku: string; warehouseId: string; min: number; max: number };

// ---- Bill of materials and production (lib/inventory/production.ts) ----

export type Bom = { id: string; sku: string; components: BundleComponent[]; /** Labour, packaging per finished unit (Rp). */ extraCost: number; note: string; updatedAt: string };
export type ProductionOrder = {
  id: string;
  number: string;
  bomId: string;
  sku: string;
  qty: number;
  warehouseId: string;
  status: "draft" | "done" | "cancelled";
  createdAt: string;
  createdBy: string;
  doneAt?: string;
  /** Unit cost of this run: Σ component HPP × qty + extra cost. */
  unitCost?: number;
  consumed?: { sku: string; qty: number; unitCost: number; lots?: { lotNo: string; qty: number }[] }[];
  lotNo?: string;
  expiry?: string | null;
  note: string;
};
