// Pricelists per customer group (pure): fixed price or percent off base per SKU, with quantity tiers.
import type { DB } from "../types";
import { salesList } from "./store";
import type { Pricelist, PricelistRule } from "./types";

export type ResolvedPrice = { price: number; base: number; source: "base" | "pricelist"; rule?: PricelistRule; pricelist?: string };

const applyRule = (base: number, kind: PricelistRule["kind"], value: number) => (kind === "fixed" ? Math.round(value) : Math.max(0, Math.round((base * (100 - value)) / 100)));

/** Pricelist of a customer (through the customer's group), or undefined. */
export function pricelistOfCustomer(db: DB, customerId: string | null | undefined): Pricelist | undefined {
  if (!customerId) return undefined;
  const c = salesList(db, "customers").find((x) => x.id === customerId);
  const g = c?.groupId ? salesList(db, "groups").find((x) => x.id === c.groupId) : undefined;
  return g?.pricelistId ? salesList(db, "pricelists").find((p) => p.id === g.pricelistId) : undefined;
}

/**
 * Unit price of a SKU for a quantity under a pricelist. Among the SKU's rules whose minQty ≤ qty, the
 * highest tier wins (ties: the lower price). Without a matching rule the pricelist's default percent
 * applies; without a pricelist, the product's base price.
 */
export function resolvePrice(db: DB, sku: string, qty: number, pl: Pricelist | undefined): ResolvedPrice {
  const p = db.products.find((x) => x.sku === sku);
  if (!p) throw new Error(`SKU "${sku}" tidak ditemukan`);
  const base = p.price;
  if (!pl) return { price: base, base, source: "base" };
  const hits = pl.rules.filter((r) => r.sku === sku && r.minQty <= qty);
  if (hits.length) {
    const top = Math.max(...hits.map((r) => r.minQty));
    const best = hits
      .filter((r) => r.minQty === top)
      .map((r) => ({ r, price: applyRule(base, r.kind, r.value) }))
      .sort((a, b) => a.price - b.price)[0]!;
    return { price: best.price, base, source: "pricelist", rule: best.r, pricelist: pl.name };
  }
  if (pl.defaultPercent > 0) return { price: applyRule(base, "percent", pl.defaultPercent), base, source: "pricelist", pricelist: pl.name };
  return { price: base, base, source: "base" };
}

export function validatePricelist(db: DB, input: { name: string; defaultPercent: number; rules: PricelistRule[] }): Omit<Pricelist, "id"> {
  const name = input.name.trim();
  if (!name || name.length > 60) throw new Error("Nama daftar harga 1–60 karakter");
  if (!Number.isFinite(input.defaultPercent) || input.defaultPercent < 0 || input.defaultPercent >= 100) throw new Error("Diskon umum harus 0 sampai di bawah 100%");
  const seen = new Set<string>();
  const rules = input.rules.map((r) => {
    if (!db.products.some((p) => p.sku === r.sku)) throw new Error(`SKU "${r.sku}" tidak ditemukan`);
    if (!Number.isSafeInteger(r.minQty) || r.minQty < 1) throw new Error(`Jumlah minimum ${r.sku} tidak valid`);
    if (r.kind !== "fixed" && r.kind !== "percent") throw new Error("Jenis aturan tidak valid");
    if (r.kind === "fixed" && (!Number.isSafeInteger(r.value) || r.value < 0)) throw new Error(`Harga ${r.sku} tidak valid`);
    if (r.kind === "percent" && (!Number.isFinite(r.value) || r.value <= 0 || r.value >= 100)) throw new Error(`Diskon ${r.sku} harus di atas 0 dan di bawah 100%`);
    const key = `${r.sku}|${r.minQty}`;
    if (seen.has(key)) throw new Error(`Aturan ${r.sku} untuk minimal ${r.minQty} ganda`);
    seen.add(key);
    return { sku: r.sku, kind: r.kind, value: r.value, minQty: r.minQty };
  });
  rules.sort((a, b) => a.sku.localeCompare(b.sku) || a.minQty - b.minQty);
  return { name, defaultPercent: input.defaultPercent, rules };
}
