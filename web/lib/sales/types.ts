// Types for sales & customer features (customers, loyalty, pricelists, quotes, invoices, PPN, repairs).
// Everything lives under DB.sales (optional) and Order.sales (optional), defaulted on read, so tenant
// documents written before these features existed keep loading without a migration.

export type CustomerAddress = {
  id: string;
  label: string;
  recipient: string;
  /** Recipient phone as entered (digits normalized on save). */
  phone: string;
  address: string;
  city: string;
};

export type Customer = {
  id: string;
  name: string;
  /** Normalized Indonesian number (62...), "" when unknown. Used to match manual orders and POS sales. */
  phone: string;
  email: string;
  addresses: CustomerAddress[];
  /** Free tags (reseller, VIP, ...). */
  tags: string[];
  note: string;
  groupId: string | null;
  /** Buyer NPWP/NIK digits for tax invoices (optional). */
  npwp?: string;
  /** Payment terms in days for invoices; absent = the group's terms. */
  termsDays?: number;
  /**
   * Marketplace buyer identities linked to this customer, `storeId|buyerName` exactly as the order
   * carries it (marketplaces mask buyer data; nothing beyond what the order has is stored).
   */
  marketplaceIds?: string[];
  /** Manual points adjustments (welcome bonus, correction). Earned and redeemed points come from orders. */
  pointAdjustments?: { id: string; at: string; delta: number; note: string; by: string }[];
  createdAt: string;
};

export type CustomerGroup = {
  id: string;
  name: string;
  pricelistId: string | null;
  /** Default payment terms for invoices, in days. */
  termsDays: number;
};

export type PricelistRule = {
  sku: string;
  /** "fixed": price per unit; "percent": percent off the base price. */
  kind: "fixed" | "percent";
  value: number;
  /** Rule applies from this quantity per line (1 = always). The highest matching tier wins. */
  minQty: number;
};

export type Pricelist = {
  id: string;
  name: string;
  /** Percent off base for SKUs without a rule (0 = base price). */
  defaultPercent: number;
  rules: PricelistRule[];
};

export type Voucher = {
  id: string;
  code: string;
  kind: "percent" | "amount";
  value: number;
  /** Cap for percent vouchers (0 = no cap). */
  maxDiscount: number;
  minSpend: number;
  /** YYYY-MM-DD, inclusive, Asia/Jakarta. Empty = no limit. */
  startDate: string;
  endDate: string;
  /** 0 = unlimited. */
  maxUses: number;
  maxUsesPerCustomer: number;
  /** Only these SKUs / categories count toward the discount (both empty = whole cart). */
  skus: string[];
  categories: string[];
  /** May be combined with an automatic promo; otherwise the voucher replaces the promo. */
  stackable: boolean;
  active: boolean;
  createdAt: string;
};

export type Promo = { id: string } & PromoInput;

export type PromoInput = {
  name: string;
  active: boolean;
  startDate: string;
  endDate: string;
} & (
  | { kind: "bxgy"; buySku: string; buyQty: number; getSku: string; getQty: number }
  | { kind: "threshold"; minSpend: number; percent: number; amount: number }
);

export type LoyaltySettings = {
  enabled: boolean;
  /** Rupiah spent (after discounts, before PPN and shipping) per point earned. */
  rpPerPoint: number;
  /** Rupiah value of one point when redeemed. */
  pointValue: number;
  /** Redemption may cover at most this percent of the cart after other discounts. */
  maxRedeemPercent: number;
};

export type TaxSettings = {
  /** Pengusaha Kena Pajak. When false no PPN is added anywhere. */
  pkp: boolean;
  npwp: string;
  /** Percent, e.g. 11. */
  rate: number;
  /** Selling prices already include PPN. */
  inclusive: boolean;
};

export type SalesLine = { sku: string; name: string; qty: number; price: number };

export type QuoteStatus = "draft" | "sent" | "converted" | "cancelled";

export type Quote = {
  id: string;
  number: string;
  customerId: string;
  createdAt: string;
  /** YYYY-MM-DD. After this date an open quote counts as expired. */
  validUntil: string;
  status: QuoteStatus;
  lines: SalesLine[];
  /** Extra discount in rupiah on the whole quote. */
  discount: number;
  shippingFee: number;
  warehouseId: string;
  note: string;
  /** Tax settings frozen when the quote was saved (PKP only). */
  tax?: TaxBreakdown;
  sentAt?: string;
  sentVia?: "whatsapp" | "email" | "manual";
  orderId?: string;
  createdBy: string;
};

export type TaxBreakdown = { rate: number; inclusive: boolean; dpp: number; ppn: number };

export type InvoicePayment = {
  id: string;
  /** YYYY-MM-DD. */
  date: string;
  amount: number;
  method: "transfer" | "cash" | "qris" | "other";
  kind: "dp" | "installment" | "full";
  reference: string;
  note: string;
  createdAt: string;
  createdBy: string;
};

export type InvoiceLine = SalesLine & { /** Index into Order.items, or -1 for a service fee line. */ orderLine: number };

export type Invoice = {
  id: string;
  number: string;
  customerId: string | null;
  customerName: string;
  orderId: string;
  /** YYYY-MM-DD. */
  issueDate: string;
  dueDate: string;
  lines: InvoiceLine[];
  /** Gross of the lines. */
  gross: number;
  discount: number;
  shippingFee: number;
  /** DPP / PPN of this invoice (PPN 0 when not PKP). */
  dpp: number;
  ppn: number;
  total: number;
  payments: InvoicePayment[];
  voidedAt?: string;
  createdAt: string;
  createdBy: string;
};

export type RepairStatus = "received" | "diagnosis" | "waiting_parts" | "repaired" | "returned" | "rejected";

export type RepairTicket = {
  id: string;
  number: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  orderId: string | null;
  productSku: string | null;
  productName: string;
  serial: string;
  complaint: string;
  warranty: boolean;
  /** YYYY-MM-DD. */
  receivedDate: string;
  status: RepairStatus;
  diagnosis: string;
  parts: { sku: string; qty: number; price: number }[];
  serviceFee: number;
  warehouseId: string;
  history: { at: string; status: RepairStatus; note: string; by: string }[];
  /** Order created when the repair is finished: parts leave stock, fee and parts count as revenue. */
  serviceOrderId?: string;
  invoiceId?: string;
  createdAt: string;
};

export type SalesState = {
  customers?: Customer[];
  groups?: CustomerGroup[];
  pricelists?: Pricelist[];
  vouchers?: Voucher[];
  promos?: Promo[];
  loyalty?: LoyaltySettings;
  tax?: TaxSettings;
  quotes?: Quote[];
  invoices?: Invoice[];
  repairs?: RepairTicket[];
};

export type OrderDiscount = { kind: "promo" | "voucher" | "points" | "manual"; label: string; amount: number; code?: string };

/** Sales info on an order (manual, POS, quote or repair orders). Marketplace orders never carry discounts. */
export type OrderSales = {
  customerId?: string;
  /** Sum of item lines (after pricelist) before discounts. */
  itemsGross: number;
  discounts: OrderDiscount[];
  voucherCode?: string;
  pointsEarned?: number;
  pointsRedeemed?: number;
  /** PKP only. Order.subtotal is the DPP (net revenue), Order.total = DPP + PPN + shipping. */
  tax?: TaxBreakdown;
  quoteId?: string;
  repairId?: string;
  /** Prices were overridden by an Owner/Admin instead of the pricelist. */
  priceOverride?: boolean;
};
