import type { BundleComponent, DB, Order, OrderItem } from "../types";
import { expiredQty } from "./lots";

// Bundles/kits are Products with a `bundle` component list and no stock rows of
// their own. Every stock effect of a bundle (reserve, deduct, release, availability)
// is applied to its components. Pure functions: safe to import from anywhere.

export function bundleOf(db: DB, sku: string | null | undefined): BundleComponent[] | null {
  if (!sku) return null;
  const p = db.products.find((x) => x.sku === sku);
  return p?.bundle?.length ? p.bundle : null;
}

export const isBundleSku = (db: DB, sku: string | null | undefined) => bundleOf(db, sku) !== null;

function physical(db: DB, sku: string, warehouseId?: string) {
  let onHand = 0, reserved = 0;
  for (const r of db.stock) {
    if (r.sku !== sku || (warehouseId && r.warehouseId !== warehouseId)) continue;
    onHand += r.onHand;
    reserved += r.reserved;
  }
  // Expired lots stay on hand but are not sellable (lib/inventory/lots.ts).
  return { onHand, reserved, available: Math.max(0, onHand - reserved - expiredQty(db, sku, warehouseId)) };
}

/**
 * Stock of a bundle: how many complete kits the components make.
 * available = min over components of floor(component available / qty).
 * onHand is the same min over on-hand; reserved is the gap, so onHand − reserved = available.
 */
export function bundleStock(db: DB, components: BundleComponent[], warehouseId?: string) {
  let onHand = Infinity, available = Infinity;
  for (const c of components) {
    const s = physical(db, c.sku, warehouseId);
    onHand = Math.min(onHand, Math.floor(Math.max(0, s.onHand) / c.qty));
    available = Math.min(available, Math.floor(s.available / c.qty));
  }
  if (!components.length) onHand = available = 0;
  return { onHand, reserved: onHand - available, available };
}

/**
 * Freeze the current bundle composition on each bundle item of an order, so a later
 * edit of the bundle does not change what this order reserved/deducts. Call before reserving.
 */
export function freezeComponents(db: DB, order: Order) {
  for (const it of order.items) {
    // Dropship lines: the supplier is frozen too, so a later change of the product keeps this order's stock effects.
    if (it.dropship === undefined && it.sku) {
      const d = db.products.find((p) => p.sku === it.sku)?.dropship;
      if (d) it.dropship = d.supplierId;
    }
    if (it.components) continue;
    const b = bundleOf(db, it.sku);
    if (b) it.components = b.map((c) => ({ ...c }));
  }
}

/** Components per unit of an order item: frozen snapshot first, else the current definition. */
export function componentsOf(db: DB, it: Pick<OrderItem, "sku" | "components">): BundleComponent[] | null {
  return it.components ?? bundleOf(db, it.sku);
}

/**
 * Expand order items to physical SKU lines (bundles → components × qty). Unmapped items
 * are skipped. Lines are not merged, so callers can keep per-item notes; use `mergeLines` to sum.
 */
export function physicalLines(db: DB, items: Pick<OrderItem, "sku" | "qty" | "components" | "dropship">[]): { sku: string; qty: number; viaBundle: string | null }[] {
  const out: { sku: string; qty: number; viaBundle: string | null }[] = [];
  for (const it of items) {
    if (!it.sku) continue;
    // Dropship lines never touch own stock (frozen supplier on reserved orders, else the product setting).
    if (it.dropship || (it.dropship === undefined && db.products.find((p) => p.sku === it.sku)?.dropship)) continue;
    const comps = componentsOf(db, it);
    if (comps) for (const c of comps) out.push({ sku: c.sku, qty: c.qty * it.qty, viaBundle: it.sku });
    else out.push({ sku: it.sku, qty: it.qty, viaBundle: null });
  }
  return out;
}

export function mergeLines(lines: { sku: string; qty: number }[]) {
  const m = new Map<string, number>();
  for (const l of lines) m.set(l.sku, (m.get(l.sku) ?? 0) + l.qty);
  return m;
}

/**
 * SKUs whose sellable quantity may have changed when `skus` changed: the SKUs themselves,
 * the components of any bundle among them, and every bundle that uses one of those.
 */
export function affectedSkus(db: DB, skus: Iterable<string>): string[] {
  const set = new Set(skus);
  for (const s of [...set]) for (const c of bundleOf(db, s) ?? []) set.add(c.sku);
  for (const p of db.products) if (p.bundle?.some((c) => set.has(c.sku))) set.add(p.sku);
  return [...set];
}

/** Validate a component list for bundle `sku`. Throws with a user-facing message. */
export function assertComponents(db: DB, sku: string, components: BundleComponent[]) {
  if (!components.length) throw new Error("Bundle butuh minimal satu komponen");
  const seen = new Set<string>();
  for (const c of components) {
    if (!Number.isInteger(c.qty) || c.qty < 1) throw new Error(`Jumlah komponen ${c.sku} tidak valid`);
    if (c.sku === sku) throw new Error("Bundle tidak boleh berisi dirinya sendiri");
    if (seen.has(c.sku)) throw new Error(`Komponen ${c.sku} tercantum dua kali`);
    seen.add(c.sku);
    const p = db.products.find((x) => x.sku === c.sku);
    if (!p) throw new Error(`SKU komponen "${c.sku}" tidak ditemukan`);
    if (p.bundle?.length) throw new Error(`${c.sku} adalah bundle; bundle di dalam bundle tidak didukung`);
    if (p.dropship) throw new Error(`${c.sku} dikirim dropship oleh pemasok dan tidak bisa jadi komponen bundle`);
  }
}
