import { dayKey } from "./format";
import { orderChannel, type OrderChannel } from "./fulfilment/common";
import type { DB, Order } from "./types";

export const countsAsSale = (o: Order) => o.status !== "cancelled" && o.status !== "unpaid";

export function orderCost(db: DB, o: Order) {
  return o.items.reduce((a, i) => a + (db.products.find((p) => p.sku === i.sku)?.cost ?? 0) * i.qty, 0);
}

export function ordersInRange(db: DB, from: Date, to: Date) {
  return db.orders.filter((o) => {
    const t = new Date(o.createdAt).getTime();
    return t >= from.getTime() && t <= to.getTime();
  });
}

export function summarize(db: DB, orders: Order[]) {
  const sales = orders.filter(countsAsSale);
  const revenue = sales.reduce((a, o) => a + o.subtotal, 0);
  const fees = sales.reduce((a, o) => a + o.platformFee, 0);
  const cogs = sales.reduce((a, o) => a + orderCost(db, o), 0);
  const units = sales.reduce((a, o) => a + o.items.reduce((b, i) => b + i.qty, 0), 0);
  return {
    orders: sales.length,
    cancelled: orders.filter((o) => o.status === "cancelled").length,
    revenue,
    fees,
    cogs,
    profit: revenue - fees - cogs,
    units,
    aov: sales.length ? Math.round(revenue / sales.length) : 0,
  };
}

/** Marketplace of the order, or "manual" for orders created in the ERP. */
export function channelOf(db: DB, o: Order): OrderChannel | null {
  return orderChannel(db, o);
}

/** Revenue per day per channel for the last `days` days (Asia/Jakarta). */
export function dailyByChannel(db: DB, days: number, now = new Date()) {
  const keys: string[] = [];
  for (let d = days - 1; d >= 0; d--) keys.push(dayKey(new Date(now.getTime() - d * 86400000)));
  const rows = keys.map((k) => ({ day: k, shopee: 0, tiktok: 0, tokopedia: 0, manual: 0 }));
  const idx = new Map(keys.map((k, i) => [k, i]));
  for (const o of db.orders) {
    if (!countsAsSale(o)) continue;
    const i = idx.get(dayKey(o.createdAt));
    const ch = channelOf(db, o);
    if (i === undefined || !ch) continue;
    rows[i][ch] += o.subtotal;
  }
  return rows;
}

export function topProducts(db: DB, orders: Order[], limit = 10) {
  const m = new Map<string, { sku: string; name: string; qty: number; revenue: number }>();
  for (const o of orders.filter(countsAsSale)) {
    for (const i of o.items) {
      const key = i.sku ?? `(unmapped) ${i.name}`;
      const p = db.products.find((x) => x.sku === i.sku);
      const cur = m.get(key) ?? { sku: i.sku ?? "-", name: p?.name ?? i.name, qty: 0, revenue: 0 };
      cur.qty += i.qty;
      cur.revenue += i.qty * i.price;
      m.set(key, cur);
    }
  }
  return [...m.values()].sort((a, b) => b.revenue - a.revenue).slice(0, limit);
}
