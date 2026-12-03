import type { DB } from "../types";
import { componentsOf } from "./bundles";
import { expiredQty } from "./lots";
import { ruleSuggestion, type RuleSuggestion } from "./reorder";
import { cheaperAlternative, suggestedCost, type Offer, type PriceSource } from "./supplier-prices";

// Restock suggestions (pure). For each stock-holding SKU:
//   perDay       = units sold in the last `windowDays` days / windowDays
//                  (paid, shipped, completed orders; bundle sales count toward components)
//   leadTime     = preferred supplier's lead time, else DEFAULT_LEAD_TIME
//   position     = available (all warehouses) + incoming (open POs)
//   reorderPoint = ceil(perDay × (leadTime + safetyDays))
//   target       = ceil(perDay × (leadTime + safetyDays + coverDays))
//   suggest      = target − position, when position ≤ reorderPoint
//   unitCost     = preferred supplier's price (price list → last price → HPP); `cheapest` names a cheaper
//                  supplier when one exists, so the buyer can switch before creating the PO.

export const DEFAULT_LEAD_TIME = 7;
export const RESTOCK_DEFAULTS = { windowDays: 30, safetyDays: 3, coverDays: 14 };

export type RestockRow = {
  sku: string;
  name: string;
  sold: number;
  perDay: number;
  leadTimeDays: number;
  supplierId: string | null;
  available: number;
  incoming: number;
  reorderPoint: number;
  target: number;
  suggestQty: number;
  /** Days until available runs out at the current pace (null = no sales). */
  daysLeft: number | null;
  unitCost: number;
  priceSource: PriceSource;
  /** A strictly cheaper offer from another supplier, if any. */
  cheapest: Offer | null;
  /** "rule": the SKU has min/max rules and suggestQty follows them; "forecast": the sales-based formula. */
  basis: "rule" | "forecast";
  /** What the sales forecast alone suggests (shown next to a rule-based quantity). */
  forecastQty: number;
  rule: RuleSuggestion | null;
};

const SOLD_STATUSES = new Set(["to_process", "ready_to_ship", "shipped", "completed"]);

/** Units sold per stock-holding SKU since `since` (bundles expanded). */
export function soldSince(db: DB, since: number) {
  const sold = new Map<string, number>();
  for (const o of db.orders) {
    if (!SOLD_STATUSES.has(o.status) || Date.parse(o.createdAt) < since) continue;
    for (const it of o.items) {
      if (!it.sku) continue;
      const comps = componentsOf(db, it);
      if (comps) for (const c of comps) sold.set(c.sku, (sold.get(c.sku) ?? 0) + c.qty * it.qty);
      else sold.set(it.sku, (sold.get(it.sku) ?? 0) + it.qty);
    }
  }
  return sold;
}

export function restockPlan(db: DB, opts: Partial<typeof RESTOCK_DEFAULTS> & { now?: number } = {}): RestockRow[] {
  const { windowDays, safetyDays, coverDays } = { ...RESTOCK_DEFAULTS, ...opts };
  const now = opts.now ?? Date.now();
  const sold = soldSince(db, now - windowDays * 86400 * 1000);
  const incoming = new Map<string, number>();
  for (const po of db.purchaseOrders ?? []) {
    if (po.status !== "ordered" && po.status !== "partial") continue;
    for (const l of po.lines) incoming.set(l.sku, (incoming.get(l.sku) ?? 0) + Math.max(0, l.qty - l.receivedQty));
  }
  const rows: RestockRow[] = [];
  for (const p of db.products) {
    if (p.bundle?.length) continue;
    let onHand = 0, reserved = 0;
    for (const r of db.stock) if (r.sku === p.sku) { onHand += r.onHand; reserved += r.reserved; }
    const available = Math.max(0, onHand - reserved - expiredQty(db, p.sku));
    const supplier = (db.suppliers ?? []).find((s) => s.skus.includes(p.sku)) ?? null;
    const leadTimeDays = supplier?.leadTimeDays ?? DEFAULT_LEAD_TIME;
    const n = sold.get(p.sku) ?? 0;
    const perDay = n / windowDays;
    const inc = incoming.get(p.sku) ?? 0;
    const price = supplier ? suggestedCost(db, supplier.id, p.sku) : { unitCost: p.cost, source: "hpp" as const };
    const position = available + inc;
    const reorderPoint = Math.ceil(perDay * (leadTimeDays + safetyDays));
    const target = Math.ceil(perDay * (leadTimeDays + safetyDays + coverDays));
    const forecastQty = perDay > 0 && position <= reorderPoint ? Math.max(0, target - position) : 0;
    // Dropship SKUs are shipped from the supplier's stock: listed, never suggested.
    const rule = p.dropship ? null : ruleSuggestion(db, p.sku, supplier?.id ?? null);
    const suggestQty = p.dropship ? 0 : rule ? rule.qty : forecastQty;
    rows.push({
      sku: p.sku,
      name: p.name,
      sold: n,
      perDay,
      leadTimeDays,
      supplierId: supplier?.id ?? null,
      available,
      incoming: inc,
      reorderPoint,
      target,
      suggestQty,
      daysLeft: perDay > 0 ? Math.floor(available / perDay) : null,
      unitCost: price.unitCost,
      priceSource: price.source,
      cheapest: cheaperAlternative(db, p.sku, supplier?.id ?? null, price.unitCost),
      basis: rule ? "rule" : "forecast",
      forecastQty,
      rule,
    });
  }
  return rows.sort((a, b) => (b.suggestQty > 0 ? 1 : 0) - (a.suggestQty > 0 ? 1 : 0) || (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity) || a.sku.localeCompare(b.sku));
}
