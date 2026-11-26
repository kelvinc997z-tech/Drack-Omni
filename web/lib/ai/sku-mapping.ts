import "server-only";
import { newId, readDB, writeDB } from "../db";
import * as erp from "../erp";
import { CHANNEL_LABEL } from "../format";
import { loadSnapshot, mutate } from "../store/snapshot";
import type { DB } from "../types";
import { callAi } from "./run";
import { arr, cleanText, int, obj, str, type Schema } from "./schema";
import { addAudit, aiOf, readAi } from "./store";
import { MATCH_TYPES, type MappingRun, type MappingSuggestion, type MatchType } from "./types";

// SKU mapping suggestions (Android: SkuMappingAgentService.kt). The model proposes a master SKU per unmapped
// listing; the user accepts or rejects; accepting calls the existing erp.mapListing.

export const MAX_LISTINGS = 30;
export const MAX_CATALOG = 200;
export const DEFAULT_ACCEPT_THRESHOLD = 85;

/** Listing id, channel, title, price and seller SKU per unmapped listing; SKU, name, category, price per product. */
export function buildMappingInput(db: DB) {
  const listings = db.listings
    .filter((l) => !l.sku && l.status === "active")
    .slice(0, MAX_LISTINGS)
    .map((l) => {
      const store = db.stores.find((s) => s.id === l.storeId);
      return { listingId: l.id, channel: store ? CHANNEL_LABEL[store.channel] : "Marketplace", title: l.title, price: l.price, ...(l.sellerSku ? { sellerSku: l.sellerSku } : {}) };
    });
  const catalog = db.products.slice(0, MAX_CATALOG).map((p) => ({
    sku: p.sku,
    name: p.name,
    category: p.category,
    price: p.price,
    ...(p.options ? { options: p.options } : {}),
    ...(p.bundle?.length ? { bundle: true } : {}),
  }));
  return { listings, catalog };
}

export const MAPPING_SCHEMA: Schema = obj({
  summary: str("Ringkasan singkat Bahasa Indonesia (1-2 kalimat) mengenai hasil analisis & kecocokan SKU."),
  suggestions: arr(
    obj({
      listingId: str("ID listing persis seperti pada daftar listing belum ter-mapping."),
      suggestedSku: str("Kode SKU master persis dari katalog produk yang paling cocok."),
      matchType: str("Jenis kecocokan antara judul listing dan SKU master.", { enum: [...MATCH_TYPES] }),
      confidencePct: int("Tingkat kepercayaan kecocokan 0 sampai 100."),
      reason: str("Penjelasan singkat Bahasa Indonesia (maks 18 kata) mengapa SKU tersebut dipilih atau perlu ditinjau."),
    }),
    "Daftar saran mapping untuk setiap listing belum ter-mapping.",
  ),
});

export function buildMappingPrompt(input: ReturnType<typeof buildMappingInput>) {
  return [
    "AI Agent Mapping SKU Drack Omni: cocokkan listing belum ter-mapping ke kode SKU master katalog berdasarkan judul, harga & atribut.",
    "Aturan: gunakan kode sku PERSIS dari katalog; EXACT_MATCH/VARIANT_MATCH (>=85) bila mirip & selisih harga wajar; BUNDLE_PRIMARY (65-79) bila paket bundling; REVIEW_NEEDED (<65) jika ragu. Lewati listing yang tidak punya padanan sama sekali.",
    "Katalog SKU Master:",
    JSON.stringify(input.catalog),
    "Listing Belum Ter-mapping:",
    JSON.stringify(input.listings),
  ].join("\n");
}

/** Keep suggestions for known unmapped listings and existing SKUs only; clamp confidence; one per listing. */
export function sanitizeMapping(raw: unknown, db: DB): { summary: string; items: Omit<MappingSuggestion, "status">[] } {
  const root = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const skus = new Set(db.products.map((p) => p.sku));
  const seen = new Set<string>();
  const items: Omit<MappingSuggestion, "status">[] = [];
  for (const s of Array.isArray(root.suggestions) ? root.suggestions : []) {
    if (!s || typeof s !== "object") continue;
    const r = s as Record<string, unknown>;
    const listing = db.listings.find((l) => l.id === r.listingId && !l.sku);
    const sku = typeof r.suggestedSku === "string" ? r.suggestedSku.trim().toUpperCase() : "";
    if (!listing || seen.has(listing.id) || !skus.has(sku)) continue;
    seen.add(listing.id);
    const conf = Math.round(Math.min(100, Math.max(0, Number(r.confidencePct) || 0)));
    const matchType = (MATCH_TYPES as readonly string[]).includes(String(r.matchType)) ? (r.matchType as MatchType) : "REVIEW_NEEDED";
    items.push({ listingId: listing.id, title: listing.title, storeId: listing.storeId, sku, matchType, confidence: matchType === "REVIEW_NEEDED" ? Math.min(conf, 64) : conf, reason: cleanText(r.reason, 160, "Disarankan oleh AI") });
  }
  items.sort((a, b) => b.confidence - a.confidence);
  return { summary: cleanText(root.summary, 400, "Analisis mapping selesai."), items };
}

function words(s: string) {
  return new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1));
}

/** AI_MOCK reply: best word overlap between title and product name. */
function mockMapping(input: ReturnType<typeof buildMappingInput>) {
  const suggestions = input.listings.flatMap((l) => {
    const lw = words(`${l.title} ${l.sellerSku ?? ""}`);
    let best: { sku: string; score: number } | null = null;
    for (const p of input.catalog) {
      const pw = words(`${p.name} ${p.sku}`);
      const score = [...pw].filter((w) => lw.has(w)).length / Math.max(1, pw.size);
      if (!best || score > best.score) best = { sku: p.sku, score };
    }
    if (!best || best.score === 0) return [];
    const pct = Math.round(50 + best.score * 50);
    return [{ listingId: l.listingId, suggestedSku: best.sku, matchType: pct >= 85 ? "EXACT_MATCH" : pct >= 65 ? "VARIANT_MATCH" : "REVIEW_NEEDED", confidencePct: pct, reason: "Kata kunci judul cocok dengan nama produk" }];
  });
  return { summary: `${suggestions.length} dari ${input.listings.length} listing punya kandidat SKU.`, suggestions };
}

export async function createMappingRun(actor: string): Promise<MappingRun> {
  await loadSnapshot();
  const db = readDB();
  const input = buildMappingInput(db);
  const base = { id: newId("aim"), createdAt: new Date().toISOString(), createdBy: actor };
  let run: MappingRun;
  if (!input.listings.length) run = { ...base, model: "-", summary: "Semua listing aktif sudah di-mapping.", items: [] };
  else if (!input.catalog.length) run = { ...base, model: "-", summary: "Belum ada produk di katalog untuk dicocokkan.", items: [] };
  else {
    const r = await callAi("mapping", { system: "Anda asisten katalog e-commerce Drack Omni. Jawab hanya JSON sesuai skema, Bahasa Indonesia.", prompt: buildMappingPrompt(input), schema: MAPPING_SCHEMA, temperature: 0.2, maxOutputTokens: 2000, mock: () => mockMapping(input) });
    const s = sanitizeMapping(r.value, readDB());
    run = { ...base, model: r.model, summary: s.summary, items: s.items.map((i) => ({ ...i, status: "pending" as const })) };
  }
  await mutate(() => writeDB((d) => void (aiOf(d).mapping = run)));
  return run;
}

/**
 * Accept or reject suggestions of the current run. Accepting re-checks that the listing is still unmapped
 * and the SKU still exists, then applies the existing mapping action. Call inside a mutation (guarded()).
 */
export async function decideMappings(runId: string, listingIds: string[], accept: boolean, actor: string) {
  const run = readAi(readDB()).mapping;
  if (!run || run.id !== runId) throw new Error("Saran mapping sudah diganti. Muat ulang halaman.");
  const at = new Date().toISOString();
  let done = 0;
  const skipped: string[] = [];
  for (const id of new Set(listingIds)) {
    const s = run.items.find((i) => i.listingId === id);
    if (!s || s.status !== "pending") continue;
    let note: string | undefined;
    if (accept) {
      const db = readDB();
      const listing = db.listings.find((l) => l.id === id);
      if (!listing) note = "Listing sudah tidak ada";
      else if (listing.sku) note = `Sudah di-mapping ke ${listing.sku}`;
      else if (!db.products.some((p) => p.sku === s.sku)) note = `SKU ${s.sku} sudah tidak ada`;
      if (!note) await erp.mapListing(id, s.sku);
    }
    writeDB((db) => {
      const item = aiOf(db).mapping?.items.find((i) => i.listingId === id);
      if (item) Object.assign(item, { status: accept && !note ? "accepted" : "rejected", decidedAt: at, decidedBy: actor, ...(note ? { note } : {}) });
      if (accept) addAudit(db, { id: newId("aia"), at, by: actor, feature: "mapping", action: `Mapping ke ${s.sku}`, target: s.title, ok: !note, message: note ?? `Diterapkan atas usulan AI (keyakinan ${s.confidence}%)` });
    });
    if (note) skipped.push(`${s.title}: ${note}`);
    else done++;
  }
  return { done, skipped };
}
