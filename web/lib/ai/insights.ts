import { ordersInRange, summarize, topProducts } from "../analytics";
import { dayKey } from "../format";
import { ORDER_CHANNEL_LABEL, orderChannel, orderStoreName } from "../fulfilment/common";
import type { DB, OrderStatus } from "../types";
import { arr, cleanList, cleanText, obj, str, type Schema } from "./schema";
import type { InsightFigures } from "./types";

// Order & performance insights (Android: OrderInsightsService.kt, PerformanceAnalyticsService.kt).
// The model receives aggregates computed here (totals, per channel, per store, top SKUs, daily totals,
// status counts), never order rows or buyer data. The page shows these same figures next to the text.

export const INSIGHT_PERIODS = { "7": "7 hari terakhir", "30": "30 hari terakhir", "90": "90 hari terakhir" } as const;
export type InsightPeriod = keyof typeof INSIGHT_PERIODS;
export const isInsightPeriod = (v: unknown): v is InsightPeriod => typeof v === "string" && Object.hasOwn(INSIGHT_PERIODS, v);

const DAY = 86400000;

export function insightAggregates(db: DB, period: InsightPeriod, now = new Date()) {
  const days = Number(period);
  const from = new Date(now.getTime() - days * DAY);
  const prevFrom = new Date(now.getTime() - 2 * days * DAY);
  const cur = ordersInRange(db, from, now);
  const prev = ordersInRange(db, prevFrom, from);
  const s = summarize(db, cur);
  const p = summarize(db, prev);
  const sales = cur.filter((o) => o.status !== "cancelled" && o.status !== "unpaid");

  const group = <K extends string>(key: (o: (typeof sales)[number]) => K) => {
    const m = new Map<K, { orders: number; revenue: number }>();
    for (const o of sales) {
      const k = key(o);
      const g = m.get(k) ?? { orders: 0, revenue: 0 };
      g.orders++;
      g.revenue += o.subtotal;
      m.set(k, g);
    }
    return [...m].sort((a, b) => b[1].revenue - a[1].revenue);
  };
  const byChannel = group((o) => ORDER_CHANNEL_LABEL[orderChannel(db, o) ?? "manual"]).map(([channel, g]) => ({ channel, ...g }));
  const byStore = group((o) => orderStoreName(db, o)).slice(0, 8).map(([store, g]) => ({ store, ...g }));
  const topSkus = topProducts(db, cur, 8).map((t) => ({ sku: t.sku, name: t.name, units: t.qty, revenue: t.revenue }));

  // Daily totals for up to 31 days, weekly beyond that (keeps the prompt short).
  const bucketDays = days > 31 ? 7 : 1;
  const buckets: { start: string; orders: number; revenue: number }[] = [];
  for (let i = Math.ceil(days / bucketDays) - 1; i >= 0; i--) buckets.push({ start: dayKey(new Date(now.getTime() - (i + 1) * bucketDays * DAY + DAY)), orders: 0, revenue: 0 });
  for (const o of sales) {
    const age = Math.floor((now.getTime() - Date.parse(o.createdAt)) / DAY / bucketDays);
    const b = buckets[buckets.length - 1 - age];
    if (b) {
      b.orders++;
      b.revenue += o.subtotal;
    }
  }
  const statusCounts: Partial<Record<OrderStatus, number>> = {};
  for (const o of cur) statusCounts[o.status] = (statusCounts[o.status] ?? 0) + 1;
  const threshold = db.settings.lowStockThreshold;
  const free = new Map<string, number>();
  for (const r of db.stock) free.set(r.sku, (free.get(r.sku) ?? 0) + r.onHand - r.reserved);
  const lowStock = db.products.filter((pr) => !pr.bundle?.length && Math.max(0, free.get(pr.sku) ?? 0) <= threshold).length;

  const figures: InsightFigures = { from: from.toISOString(), to: now.toISOString(), orders: s.orders, revenue: s.revenue, profit: s.profit, aov: s.aov, cancelled: s.cancelled, prevOrders: p.orders, prevRevenue: p.revenue };
  return {
    figures,
    payload: {
      period: INSIGHT_PERIODS[period],
      totals: { orders: s.orders, revenue: s.revenue, grossProfit: s.profit, platformFees: s.fees, units: s.units, aov: s.aov, cancelled: s.cancelled, cancelRatePct: cur.length ? Math.round((s.cancelled / cur.length) * 1000) / 10 : 0 },
      previousPeriod: { orders: p.orders, revenue: p.revenue, grossProfit: p.profit, aov: p.aov },
      byChannel,
      byStore,
      topSkus,
      [bucketDays === 1 ? "daily" : "weekly"]: buckets,
      statusCounts,
      stock: { lowStockSkus: lowStock, threshold, unmappedListings: db.listings.filter((l) => !l.sku).length },
    },
  };
}

export const INSIGHT_SCHEMA: Schema = obj({
  headline: str("Judul singkat Bahasa Indonesia untuk kondisi bisnis periode ini."),
  summary: str("Ringkasan 2-3 kalimat berbasis angka dari input."),
  trends: arr(str(), "2 sampai 4 tren utama (omzet, pesanan, channel), sebut angkanya."),
  bestStores: arr(str(), "1 sampai 3 toko terbaik beserta angkanya."),
  bestSkus: arr(str(), "1 sampai 3 SKU terbaik (kode SKU persis) beserta angkanya."),
  anomalies: arr(str(), "0 sampai 3 anomali (lonjakan, penurunan, pembatalan tinggi). Kosong bila tidak ada."),
  recommendations: arr(str(), "2 sampai 4 rekomendasi konkret yang bisa dijalankan minggu ini."),
});

export function buildInsightPrompt(payload: ReturnType<typeof insightAggregates>["payload"]) {
  return [
    "Anda analis penjualan & operasional e-commerce untuk Drack Omni. Analisis agregat berikut (angka sudah dihitung sistem).",
    "Aturan: pakai hanya angka dari data; jangan mengarang angka; mata uang Rupiah; kalimat singkat Bahasa Indonesia.",
    JSON.stringify(payload),
  ].join("\n");
}

export function sanitizeInsight(raw: unknown) {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    headline: cleanText(r.headline, 140, "Insight penjualan"),
    summary: cleanText(r.summary, 600),
    trends: cleanList(r.trends, 4, 240),
    bestStores: cleanList(r.bestStores, 3, 200),
    bestSkus: cleanList(r.bestSkus, 3, 200),
    anomalies: cleanList(r.anomalies, 3, 240),
    recommendations: cleanList(r.recommendations, 4, 240),
  };
}

export function mockInsight(payload: ReturnType<typeof insightAggregates>["payload"]) {
  const t = payload.totals;
  const prev = payload.previousPeriod;
  const change = prev.revenue ? Math.round(((t.revenue - prev.revenue) / prev.revenue) * 100) : null;
  const rp = (n: number) => `Rp${n.toLocaleString("id-ID")}`;
  return {
    headline: change === null ? `${t.orders} pesanan, ${payload.period}` : `Omzet ${change >= 0 ? "naik" : "turun"} ${Math.abs(change)}% dibanding periode sebelumnya`,
    summary: `${t.orders} pesanan dengan omzet ${rp(t.revenue)} dan laba kotor ${rp(t.grossProfit)}. Rata-rata per pesanan ${rp(t.aov)}.`,
    trends: payload.byChannel.slice(0, 3).map((c) => `${c.channel}: ${c.orders} pesanan, ${rp(c.revenue)}`),
    bestStores: payload.byStore.slice(0, 2).map((s) => `${s.store}: ${rp(s.revenue)}`),
    bestSkus: payload.topSkus.slice(0, 3).map((s) => `${s.sku}: ${s.units} unit, ${rp(s.revenue)}`),
    anomalies: t.cancelRatePct > 10 ? [`Pembatalan ${t.cancelRatePct}% dari pesanan`] : [],
    recommendations: [
      payload.stock.lowStockSkus ? `Restock ${payload.stock.lowStockSkus} SKU yang stoknya menipis.` : "Pertahankan stok SKU terlaris.",
      payload.stock.unmappedListings ? `Mapping ${payload.stock.unmappedListings} listing agar stok ikut tersinkron.` : "Cek harga SKU dengan margin tipis.",
    ],
  };
}
