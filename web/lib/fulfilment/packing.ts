// Pure packing verification, shared by the packing station (client) and the server action.
import type { Order, Product } from "../types";

export type PackLine = {
  key: string;
  sku: string | null;
  name: string;
  qty: number;
  /** Codes a scanner may send for this line (SKU, plus a product barcode when the catalogue has one). */
  codes: string[];
};

export type PackCounts = Record<string, number>;
export type ScanResult =
  | { kind: "ok"; key: string; done: boolean }
  | { kind: "over_scan"; key: string }
  | { kind: "wrong_item"; code: string };

export const normalizeCode = (s: string) => s.trim().toUpperCase().replace(/\s+/g, "");

export const PACKABLE: Order["status"][] = ["to_process", "ready_to_ship"];

export function packLines(order: Pick<Order, "items">, products: Pick<Product, "sku" | "name">[]): PackLine[] {
  const map = new Map<string, PackLine>();
  for (const it of order.items) {
    // Dropship lines ship from the supplier: nothing to pack here.
    if (it.dropship) continue;
    const key = it.sku ?? `?${it.name}`;
    const cur = map.get(key);
    if (cur) {
      cur.qty += it.qty;
      continue;
    }
    const p = it.sku ? products.find((x) => x.sku === it.sku) : undefined;
    // `barcode` is not part of the master product yet; picked up if the catalogue adds it.
    const barcode = (p as { barcode?: unknown } | undefined)?.barcode;
    const codes = it.sku ? [it.sku, ...(typeof barcode === "string" && barcode ? [barcode] : [])].map(normalizeCode) : [];
    map.set(key, { key, sku: it.sku, name: p?.name ?? it.name, qty: it.qty, codes });
  }
  return [...map.values()];
}

/** Apply one scanned code. Counts are returned as a new object; over-scans and wrong items leave them unchanged. */
export function applyScan(lines: PackLine[], counts: PackCounts, raw: string): { result: ScanResult; counts: PackCounts } {
  const code = normalizeCode(raw);
  const line = lines.find((l) => l.codes.includes(code));
  if (!line) return { result: { kind: "wrong_item", code }, counts };
  const have = counts[line.key] ?? 0;
  if (have >= line.qty) return { result: { kind: "over_scan", key: line.key }, counts };
  const next = { ...counts, [line.key]: have + 1 };
  return { result: { kind: "ok", key: line.key, done: have + 1 === line.qty }, counts: next };
}

export function verifyPacking(lines: PackLine[], counts: PackCounts) {
  const missing = lines.filter((l) => (counts[l.key] ?? 0) < l.qty).map((l) => ({ key: l.key, name: l.name, left: l.qty - (counts[l.key] ?? 0) }));
  const over = lines.filter((l) => (counts[l.key] ?? 0) > l.qty).map((l) => l.key);
  const unknown = Object.keys(counts).filter((k) => !lines.some((l) => l.key === k) && counts[k] > 0);
  const scanned = lines.reduce((a, l) => a + Math.min(l.qty, counts[l.key] ?? 0), 0);
  const total = lines.reduce((a, l) => a + l.qty, 0);
  return { complete: missing.length === 0 && over.length === 0 && unknown.length === 0, missing, over, unknown, scanned, total };
}

/** Find the order an order-number or resi scan refers to. */
export function matchOrder<T extends Pick<Order, "externalOrderId" | "trackingNo">>(orders: T[], raw: string): T | undefined {
  const code = normalizeCode(raw);
  if (!code) return undefined;
  return orders.find((o) => normalizeCode(o.externalOrderId) === code) ?? orders.find((o) => o.trackingNo && normalizeCode(o.trackingNo) === code);
}
