import { componentsOf } from "../inventory/bundles";
import { restockPlan, RESTOCK_DEFAULTS, type RestockRow } from "../inventory/restock";
import type { DB } from "../types";
import { arr, cleanList, cleanText, int, obj, str, type Schema } from "./schema";
import { FORECAST_CONFIDENCE, type ForecastConfidence, type ForecastNote } from "./types";

// Stock forecast (Android: InventoryForecastService.kt). The numbers are computed here, deterministically;
// the model only adds a narrative and may adjust the reorder quantity within ±50 % of the computed one.
//
//   sold7 / sold30 = units sold in the last 7 / 30 days (paid, shipped, completed; bundles to components)
//   rate           = (sold7 / 7 + sold30 / 30) / 2           (recent week and month weigh the same)
//   stockout       = floor(available / rate) days             (null without sales)
//   reorderPoint   = ceil(rate × (leadTime + safetyDays))
//   target         = ceil(rate × (leadTime + safetyDays + coverDays))
//   reorderQty     = target − (available + incoming), rounded up to a multiple of 5, when the position is at
//                    or below the reorder point; else 0
//   reorderInDays  = floor((position − reorderPoint) / rate), at least 0

const DAY = 86400000;
const SOLD = new Set(["to_process", "ready_to_ship", "shipped", "completed"]);

export const FORECAST_DEFAULTS = { safetyDays: RESTOCK_DEFAULTS.safetyDays, coverDays: 30, seriesDays: 14, maxAiSkus: 25 };

export type ForecastRow = {
  sku: string;
  name: string;
  available: number;
  incoming: number;
  leadTimeDays: number;
  supplierId: string | null;
  unitCost: number;
  sold7: number;
  sold30: number;
  /** Units per day for the last `seriesDays` days, oldest first. */
  series: number[];
  rate: number;
  trend: "naik" | "turun" | "stabil";
  daysUntilStockout: number | null;
  reorderPoint: number;
  reorderQty: number;
  reorderInDays: number | null;
};

export const roundUp5 = (n: number) => (n <= 0 ? 0 : Math.ceil(n / 5) * 5);

/** Units sold per stock-holding SKU per day for the last `days` days (index 0 = oldest day). */
export function dailySold(db: DB, days: number, now: number) {
  const out = new Map<string, number[]>();
  const add = (sku: string, idx: number, qty: number) => {
    let a = out.get(sku);
    if (!a) out.set(sku, (a = new Array(days).fill(0)));
    a[idx] += qty;
  };
  for (const o of db.orders) {
    if (!SOLD.has(o.status)) continue;
    const age = Math.floor((now - Date.parse(o.createdAt)) / DAY);
    if (!(age >= 0 && age < days)) continue;
    const idx = days - 1 - age;
    for (const it of o.items) {
      if (!it.sku) continue;
      const comps = componentsOf(db, it);
      if (comps) for (const c of comps) add(c.sku, idx, c.qty * it.qty);
      else add(it.sku, idx, it.qty);
    }
  }
  return out;
}

export function forecastRows(db: DB, opts: Partial<typeof FORECAST_DEFAULTS> & { now?: number } = {}): ForecastRow[] {
  const { safetyDays, coverDays, seriesDays } = { ...FORECAST_DEFAULTS, ...opts };
  const now = opts.now ?? Date.now();
  const daily = dailySold(db, 30, now);
  const base: RestockRow[] = restockPlan(db, { now, safetyDays, coverDays });
  return base
    .map((r) => {
      const d = daily.get(r.sku) ?? new Array(30).fill(0);
      const sold30 = d.reduce((a, b) => a + b, 0);
      const sold7 = d.slice(-7).reduce((a, b) => a + b, 0);
      const avg7 = sold7 / 7;
      const avg30 = sold30 / 30;
      const rate = (avg7 + avg30) / 2;
      const position = r.available + r.incoming;
      const reorderPoint = Math.ceil(rate * (r.leadTimeDays + safetyDays));
      const target = Math.ceil(rate * (r.leadTimeDays + safetyDays + coverDays));
      const reorderQty = rate > 0 && position <= reorderPoint ? roundUp5(target - position) : 0;
      const trend: ForecastRow["trend"] = avg30 === 0 ? "stabil" : avg7 > avg30 * 1.2 ? "naik" : avg7 < avg30 * 0.8 ? "turun" : "stabil";
      return {
        sku: r.sku,
        name: r.name,
        available: r.available,
        incoming: r.incoming,
        leadTimeDays: r.leadTimeDays,
        supplierId: r.supplierId,
        unitCost: r.unitCost,
        sold7,
        sold30,
        series: d.slice(-seriesDays),
        rate: Math.round(rate * 100) / 100,
        trend,
        daysUntilStockout: rate > 0 ? Math.floor(r.available / rate) : null,
        reorderPoint,
        reorderQty,
        reorderInDays: rate > 0 ? Math.max(0, Math.floor((position - reorderPoint) / rate)) : null,
      };
    })
    .sort((a, b) => (b.reorderQty > 0 ? 1 : 0) - (a.reorderQty > 0 ? 1 : 0) || (a.daysUntilStockout ?? Infinity) - (b.daysUntilStockout ?? Infinity) || a.sku.localeCompare(b.sku));
}

/** Bounds of the model's adjustment: ±50 % of the computed quantity (0 stays within one cover period of sales). */
export function adjustBounds(row: Pick<ForecastRow, "reorderQty" | "rate">, coverDays = FORECAST_DEFAULTS.coverDays) {
  if (row.reorderQty > 0) return { min: roundUp5(Math.floor(row.reorderQty * 0.5)), max: roundUp5(Math.ceil(row.reorderQty * 1.5)) };
  return { min: 0, max: roundUp5(Math.ceil(row.rate * coverDays)) };
}

/** SKUs that sell, most urgent first, as aggregates (no orders, no buyers). */
export function buildForecastInput(rows: ForecastRow[], db: DB) {
  return rows
    .filter((r) => r.sold30 > 0)
    .slice(0, FORECAST_DEFAULTS.maxAiSkus)
    .map((r) => ({
      sku: r.sku,
      name: r.name,
      category: db.products.find((p) => p.sku === r.sku)?.category ?? "",
      available: r.available,
      incoming: r.incoming,
      leadTimeDays: r.leadTimeDays,
      sold7: r.sold7,
      sold30: r.sold30,
      last14Days: r.series,
      ratePerDay: r.rate,
      daysUntilStockout: r.daysUntilStockout,
      computedReorderQty: r.reorderQty,
    }));
}

export const FORECAST_SCHEMA: Schema = obj({
  headline: str("Judul singkat urgensi restock, misal 'Restock 4 SKU dalam 5 hari'."),
  summary: str("Ringkasan 2-3 kalimat tentang kecepatan penjualan dan tren 7 vs 30 hari."),
  actionSteps: arr(str(), "2 sampai 4 langkah taktis pengadaan dalam Bahasa Indonesia."),
  items: arr(
    obj({
      sku: str("Kode SKU persis seperti pada input."),
      adjustedQty: int("Jumlah restock yang disarankan setelah mempertimbangkan tren (kelipatan 5)."),
      note: str("Alasan singkat (maks 15 kata) untuk penyesuaian atau konfirmasi angka."),
      confidence: str("Keyakinan berdasarkan konsistensi penjualan.", { enum: [...FORECAST_CONFIDENCE] }),
    }),
  ),
});

export function buildForecastPrompt(input: ReturnType<typeof buildForecastInput>, threshold: number) {
  return [
    "Anda perencana rantai pasok & permintaan inventaris untuk Drack Omni. Angka laju, hari sampai habis, dan computedReorderQty sudah dihitung sistem: jangan mengarang angka baru selain adjustedQty.",
    "Instruksi:",
    "1. Bandingkan sold7 (7 hari) dengan sold30 (30 hari) untuk menilai tren naik/turun.",
    "2. adjustedQty: mulai dari computedReorderQty, sesuaikan maksimal ±50% bila tren jelas berubah; kelipatan 5. Sistem membatasi angka di luar rentang itu.",
    `3. Batas stok aman (low-stock threshold): ${threshold} unit.`,
    "4. Berikan 2-4 actionSteps konkret (urutan pemesanan, pemasok, gudang).",
    "Data SKU:",
    JSON.stringify(input),
  ].join("\n");
}

/** Model reply → notes for known SKUs only, adjustments clamped to adjustBounds. */
export function sanitizeForecast(raw: unknown, rows: ForecastRow[]): { headline: string; summary: string; actionSteps: string[]; items: ForecastNote[] } {
  const root = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const bySku = new Map(rows.map((r) => [r.sku, r]));
  const items: ForecastNote[] = [];
  const seen = new Set<string>();
  for (const it of Array.isArray(root.items) ? root.items : []) {
    if (!it || typeof it !== "object") continue;
    const r = it as Record<string, unknown>;
    const row = bySku.get(String(r.sku));
    if (!row || seen.has(row.sku)) continue;
    seen.add(row.sku);
    const { min, max } = adjustBounds(row);
    const n = Number(r.adjustedQty);
    const adjustedQty = Number.isFinite(n) ? Math.min(max, Math.max(min, roundUp5(Math.round(n)))) : row.reorderQty;
    const confidence = (FORECAST_CONFIDENCE as readonly string[]).includes(String(r.confidence)) ? (r.confidence as ForecastConfidence) : "RENDAH";
    items.push({ sku: row.sku, baseQty: row.reorderQty, adjustedQty, note: cleanText(r.note, 140), confidence });
  }
  return { headline: cleanText(root.headline, 120, "Ramalan stok"), summary: cleanText(root.summary, 500), actionSteps: cleanList(root.actionSteps, 4, 200), items };
}

export function mockForecast(input: ReturnType<typeof buildForecastInput>) {
  const urgent = input.filter((r) => r.computedReorderQty > 0);
  return {
    headline: urgent.length ? `Restock ${urgent.length} SKU dalam ${Math.max(0, Math.min(...urgent.map((r) => r.daysUntilStockout ?? 30)))} hari` : "Stok cukup untuk 30 hari ke depan",
    summary: "Penjualan 7 hari terakhir dibandingkan rata-rata 30 hari. SKU dengan tren naik diberi tambahan stok pengaman.",
    actionSteps: ["Pesan SKU paling mendesak hari ini ke pemasok utama.", "Gabungkan SKU dari pemasok yang sama dalam satu PO."],
    items: input.map((r) => {
      const up = r.sold7 / 7 > (r.sold30 / 30) * 1.2;
      return { sku: r.sku, adjustedQty: up ? Math.ceil((r.computedReorderQty * 1.2) / 5) * 5 : r.computedReorderQty, note: up ? "Tren 7 hari naik, tambah stok pengaman" : "Sesuai hitungan sistem", confidence: r.sold30 >= 10 ? "TINGGI" : "SEDANG" };
    }),
  };
}
