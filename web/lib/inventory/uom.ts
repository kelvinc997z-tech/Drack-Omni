import type { DB, Product, PurchaseOrderLine, PurchaseUnit } from "../types";

// Units of measure (pure). Every quantity in stock, orders, movements and PO lines is in the product's
// base unit (default "pcs"). A purchase unit is a named pack of base units (karton = 24 pcs). A PO line
// ordered per karton keeps qty and unitCost in base units and remembers the unit for display:
//   qty (base)      = packs × factor
//   unitCost (base) = packCost / factor      (may carry decimals: 100.000 / 24)
//   line value      = round(qty × unitCost)  (whole rupiah, so 48 × 100000/24 = 200.000 exactly)
// Receiving converts to base units, so the weighted-average HPP per base unit stays correct.

export const BASE_UNIT = "pcs";
export const MAX_FACTOR = 100_000;

export const baseUnitOf = (p: Pick<Product, "unit"> | undefined) => p?.unit?.trim() || BASE_UNIT;
export const purchaseUnitsOf = (p: Pick<Product, "purchaseUnits"> | undefined): PurchaseUnit[] => p?.purchaseUnits ?? [];
/** Default purchase unit for restock: the first one listed. */
export const defaultPurchaseUnit = (p: Pick<Product, "purchaseUnits"> | undefined): PurchaseUnit | null => purchaseUnitsOf(p)[0] ?? null;

export function unitByName(p: Pick<Product, "purchaseUnits" | "unit"> | undefined, name: string | undefined | null): PurchaseUnit | null {
  if (!name) return null;
  const n = name.trim().toLowerCase();
  if (!n || n === baseUnitOf(p).toLowerCase()) return null;
  return purchaseUnitsOf(p).find((u) => u.name.toLowerCase() === n) ?? null;
}

/** Whole rupiah value of a line: qty × unit cost, rounded once. */
export const lineValue = (qty: number, unitCost: number) => Math.round(qty * unitCost);

/** Round a per-base-unit cost to 4 decimals (keeps JSON short, exact enough for any factor ≤ 100.000). */
export const roundCost = (n: number) => Math.round(n * 10_000) / 10_000;

/** Validate and normalise a list of purchase units. Throws a user-facing message. */
export function cleanPurchaseUnits(units: { name: string; factor: number }[], baseUnit = BASE_UNIT): PurchaseUnit[] {
  const out: PurchaseUnit[] = [];
  for (const u of units) {
    const name = u.name.trim().toLowerCase();
    if (!name && !u.factor) continue;
    if (!name) throw new Error("Nama satuan beli wajib diisi (mis. karton, lusin)");
    if (name.length > 20) throw new Error("Nama satuan maksimal 20 karakter");
    if (!Number.isSafeInteger(u.factor) || u.factor < 2 || u.factor > MAX_FACTOR) throw new Error(`Isi satuan ${name} harus angka bulat 2 sampai ${MAX_FACTOR.toLocaleString("id-ID")}`);
    if (name === baseUnit.toLowerCase()) throw new Error(`"${name}" sudah dipakai sebagai satuan dasar`);
    if (out.some((x) => x.name === name)) throw new Error(`Satuan ${name} tercantum dua kali`);
    out.push({ name, factor: u.factor });
  }
  if (out.length > 5) throw new Error("Maksimal 5 satuan beli per produk");
  return out;
}

/** Convert a quantity and price typed in a purchase unit to base units. */
export function toBase(p: Pick<Product, "purchaseUnits" | "unit"> | undefined, input: { qty: number; unitCost: number; uom?: string | null }) {
  const unit = unitByName(p, input.uom ?? null);
  if (input.uom && input.uom.trim().toLowerCase() !== baseUnitOf(p).toLowerCase() && !unit) throw new Error(`Satuan "${input.uom}" tidak dikenal untuk produk ini`);
  if (!unit) return { qty: input.qty, unitCost: input.unitCost };
  return { qty: input.qty * unit.factor, unitCost: roundCost(input.unitCost / unit.factor), uom: unit.name, uomFactor: unit.factor, packCost: input.unitCost };
}

/** Quantity of a line in its own unit, e.g. { qty: 2, unit: "karton" }; whole when it divides, else null. */
export function lineInUnit(l: Pick<PurchaseOrderLine, "qty" | "uom" | "uomFactor">, qty = l.qty) {
  if (!l.uom || !l.uomFactor || l.uomFactor < 2) return null;
  return { packs: qty / l.uomFactor, unit: l.uom, whole: qty % l.uomFactor === 0 };
}

/** Price per purchase unit of a line (typed price when known). */
export function packCostOf(l: Pick<PurchaseOrderLine, "unitCost" | "uomFactor" | "packCost">) {
  if (!l.uomFactor || l.uomFactor < 2) return l.unitCost;
  return l.packCost ?? Math.round(l.unitCost * l.uomFactor);
}

/** "2 karton + 3 pcs" style text for a base quantity in a given pack size. */
export function formatPacks(qty: number, unit: PurchaseUnit | null, base = BASE_UNIT) {
  const fmt = (n: number) => n.toLocaleString("id-ID");
  if (!unit) return `${fmt(qty)} ${base}`;
  const packs = Math.floor(qty / unit.factor);
  const rest = qty - packs * unit.factor;
  if (!packs) return `${fmt(rest)} ${base}`;
  return rest ? `${fmt(packs)} ${unit.name} + ${fmt(rest)} ${base}` : `${fmt(packs)} ${unit.name}`;
}

/** Text for a PO line in both units: "2 karton (48 pcs)" or "30 pcs". */
export function describeLineQty(db: DB, l: Pick<PurchaseOrderLine, "sku" | "qty" | "uom" | "uomFactor">, qty = l.qty) {
  const base = baseUnitOf(db.products.find((p) => p.sku === l.sku));
  const u = lineInUnit(l, qty);
  const fmt = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 2 });
  return u ? `${fmt(u.packs)} ${u.unit} (${fmt(qty)} ${base})` : `${fmt(qty)} ${base}`;
}

/** Round a base quantity up to whole packs. */
export const roundUpToPack = (qty: number, factor: number) => (factor > 1 ? Math.ceil(qty / factor) * factor : qty);
