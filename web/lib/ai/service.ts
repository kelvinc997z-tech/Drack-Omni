import "server-only";
import { newId, readDB, writeDB } from "../db";
import { dayKey } from "../format";
import { loadSnapshot, mutate } from "../store/snapshot";
import type { Channel } from "../types";
import { buildForecastInput, buildForecastPrompt, forecastRows, FORECAST_SCHEMA, mockForecast, sanitizeForecast } from "./forecast";
import { buildInsightPrompt, INSIGHT_SCHEMA, insightAggregates, mockInsight, sanitizeInsight, type InsightPeriod } from "./insights";
import { callAi } from "./run";
import { buildSeoInput, buildSeoPrompt, fitTitle, mockSeo, sanitizeSeo, SEO_SCHEMA, SEO_TITLE_LIMIT } from "./seo";
import { addAudit, AI_LIMITS, aiOf, pushCapped, readAi } from "./store";
import type { ForecastRun, InsightRun, SeoRun } from "./types";

const SYSTEM = "Anda asisten analitik Drack Omni untuk seller marketplace Indonesia. Jawab hanya JSON sesuai skema, Bahasa Indonesia.";

export async function createForecastRun(actor: string): Promise<ForecastRun> {
  await loadSnapshot();
  const db = readDB();
  const rows = forecastRows(db);
  const input = buildForecastInput(rows, db);
  const base = { id: newId("aif"), createdAt: new Date().toISOString(), createdBy: actor };
  let run: ForecastRun;
  if (!input.length) run = { ...base, model: "-", headline: "Belum ada penjualan 30 hari terakhir", summary: "Ramalan butuh data penjualan. Angka akan muncul setelah ada pesanan.", actionSteps: [], items: [] };
  else {
    const r = await callAi("forecast", { system: SYSTEM, prompt: buildForecastPrompt(input, db.settings.lowStockThreshold), schema: FORECAST_SCHEMA, temperature: 0.2, maxOutputTokens: 2000, mock: () => mockForecast(input) });
    run = { ...base, model: r.model, ...sanitizeForecast(r.value, rows) };
  }
  await mutate(() => writeDB((d) => void (aiOf(d).forecast = run)));
  return run;
}

/** Cache key: one insight per period per day (Asia/Jakarta). */
export const insightKey = (period: InsightPeriod, now = new Date()) => `${period}:${dayKey(now)}`;

export function cachedInsight(db: Parameters<typeof readAi>[0], period: InsightPeriod, now = new Date()) {
  return readAi(db).insights?.find((i) => i.key === insightKey(period, now)) ?? null;
}

/** Today's insight for the period, from the cache unless `refresh`. */
export async function getOrCreateInsight(period: InsightPeriod, actor: string, refresh = false): Promise<{ run: InsightRun; cached: boolean }> {
  await loadSnapshot();
  const db = readDB();
  const hit = cachedInsight(db, period);
  if (hit && !refresh) return { run: hit, cached: true };
  const { figures, payload } = insightAggregates(db, period);
  const r = await callAi("insight", { system: SYSTEM, prompt: buildInsightPrompt(payload), schema: INSIGHT_SCHEMA, temperature: 0.25, maxOutputTokens: 1600, mock: () => mockInsight(payload) });
  const run: InsightRun = { key: insightKey(period), period, createdAt: new Date().toISOString(), createdBy: actor, model: r.model, figures, ...sanitizeInsight(r.value) };
  await mutate(() =>
    writeDB((d) => {
      const list = (aiOf(d).insights ??= []);
      const i = list.findIndex((x) => x.key === run.key);
      if (i >= 0) list.splice(i, 1);
      pushCapped(list, run, AI_LIMITS.insights);
    }),
  );
  return { run, cached: false };
}

export async function createSeoRun(sku: string, highlights: string, actor: string): Promise<SeoRun> {
  await loadSnapshot();
  const db = readDB();
  const input = buildSeoInput(db, sku, highlights);
  const r = await callAi("seo", { speed: "fast", system: SYSTEM, prompt: buildSeoPrompt(input), schema: SEO_SCHEMA, temperature: 0.4, maxOutputTokens: 2400, mock: () => mockSeo(input) });
  const s = sanitizeSeo(r.value, input.name);
  if (!s.channels.length) throw new Error("Jawaban AI tidak berisi saran judul. Coba lagi.");
  const run: SeoRun = { id: newId("ais"), sku, createdAt: new Date().toISOString(), createdBy: actor, model: r.model, ...s };
  await mutate(() =>
    writeDB((d) => {
      const list = (aiOf(d).seo ??= []);
      pushCapped(list, run, AI_LIMITS.seo);
    }),
  );
  return run;
}

/**
 * "Terapkan": set the local title of this SKU's listings on one channel to the suggested title. Not sent to
 * the marketplace. Call inside a mutation (guarded()). Returns how many listings changed.
 */
export function applySeoTitle(runId: string, channel: Channel, actor: string) {
  return writeDB((db) => {
    const run = aiOf(db).seo?.find((r) => r.id === runId);
    const copy = run?.channels.find((c) => c.channel === channel);
    if (!run || !copy) throw new Error("Saran judul tidak ditemukan. Buat saran baru.");
    const title = fitTitle(copy.title, SEO_TITLE_LIMIT[channel]).title;
    if (!title) throw new Error("Judul kosong");
    const storeIds = new Set(db.stores.filter((s) => s.channel === channel).map((s) => s.id));
    const listings = db.listings.filter((l) => l.sku === run.sku && storeIds.has(l.storeId));
    if (!listings.length) throw new Error("Belum ada listing SKU ini di channel tersebut. Salin judulnya saja.");
    for (const l of listings) l.title = title;
    addAudit(db, { id: newId("aia"), at: new Date().toISOString(), by: actor, feature: "seo", action: "Judul diterapkan (lokal)", target: `${run.sku} · ${channel}`, ok: true, message: `${listings.length} listing diubah di Drack Omni, tidak dikirim ke marketplace` });
    return listings.length;
  });
}
