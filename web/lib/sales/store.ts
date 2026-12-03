import type { DB } from "../types";
import type { Customer, CustomerGroup, Invoice, LoyaltySettings, Pricelist, Promo, Quote, RepairTicket, SalesState, TaxSettings, Voucher } from "./types";

// DB.sales and every collection inside it are optional: older tenant documents have none of them.
// Writers use the `...Of` helpers (they create the arrays); render code uses `salesList` (never mutates).

export const DEFAULT_LOYALTY: LoyaltySettings = { enabled: false, rpPerPoint: 10000, pointValue: 100, maxRedeemPercent: 50 };
export const DEFAULT_TAX: TaxSettings = { pkp: false, npwp: "", rate: 11, inclusive: true };

const state = (db: DB): SalesState => (db.sales ??= {});

export const customersOf = (db: DB): Customer[] => (state(db).customers ??= []);
export const groupsOf = (db: DB): CustomerGroup[] => (state(db).groups ??= []);
export const pricelistsOf = (db: DB): Pricelist[] => (state(db).pricelists ??= []);
export const vouchersOf = (db: DB): Voucher[] => (state(db).vouchers ??= []);
export const promosOf = (db: DB): Promo[] => (state(db).promos ??= []);
export const quotesOf = (db: DB): Quote[] => (state(db).quotes ??= []);
export const invoicesOf = (db: DB): Invoice[] => (state(db).invoices ??= []);
export const repairsOf = (db: DB): RepairTicket[] => (state(db).repairs ??= []);

type ListKey = "customers" | "groups" | "pricelists" | "vouchers" | "promos" | "quotes" | "invoices" | "repairs";

/** Read-only access for pages: an empty array when the collection does not exist yet. */
export function salesList<K extends ListKey>(db: DB, key: K): NonNullable<SalesState[K]> {
  return (db.sales?.[key] ?? []) as NonNullable<SalesState[K]>;
}

export const loyaltyOf = (db: DB): LoyaltySettings => ({ ...DEFAULT_LOYALTY, ...db.sales?.loyalty });
export const taxOf = (db: DB): TaxSettings => ({ ...DEFAULT_TAX, ...db.sales?.tax });
