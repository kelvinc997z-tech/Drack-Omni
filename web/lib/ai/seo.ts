import { CHANNEL_LABEL } from "../format";
import type { Channel, DB } from "../types";
import { arr, cleanList, cleanText, obj, str, type Schema } from "./schema";
import type { SeoChannelCopy } from "./types";

// Listing SEO suggestions (Android: ListingSeoService.kt). Suggestions only: nothing is pushed to a
// marketplace. "Terapkan" changes the title of the local listing record, which the next listing import
// from the marketplace overwrites again.

export const SEO_CHANNELS: Channel[] = ["shopee", "tokopedia", "tiktok"];

/** Title limits used here. Tokopedia allows 70 characters; Shopee 120; TikTok Shop allows more, but titles
 * past ~100 characters are cut off in the video feed, so 100 is the cap applied here. */
export const SEO_TITLE_LIMIT: Record<Channel, number> = { shopee: 120, tokopedia: 70, tiktok: 100 };
export const SEO_DESCRIPTION_LIMIT = 3000;

const GUIDE: Record<Channel, string> = {
  shopee: "Shopee: kata kunci inti di 35 karakter pertama, 70-120 karakter, tanpa emoji berlebihan.",
  tokopedia: "Tokopedia: struktur [Jenis Produk] + [Merek/Seri] + [Varian/Material] + [Keunggulan], maks 70 karakter.",
  tiktok: "TikTok Shop: singkat jelas 55-100 karakter agar tidak terpotong di feed video, langsung menonjolkan value produk.",
};

export function buildSeoInput(db: DB, sku: string, highlights: string) {
  const p = db.products.find((x) => x.sku === sku);
  if (!p) throw new Error("Produk tidak ditemukan");
  let available = 0;
  const cities = new Set<string>();
  for (const r of db.stock) {
    if (r.sku !== sku) continue;
    available += Math.max(0, r.onHand - r.reserved);
    if (r.onHand > r.reserved) {
      const w = db.warehouses.find((x) => x.id === r.warehouseId);
      if (w?.city) cities.add(w.city);
    }
  }
  const existing = db.listings
    .filter((l) => l.sku === sku)
    .slice(0, 6)
    .map((l) => ({ channel: CHANNEL_LABEL[db.stores.find((s) => s.id === l.storeId)?.channel ?? "shopee"], title: l.title }));
  return {
    sku: p.sku,
    name: p.name,
    category: p.category,
    price: p.price,
    weightGram: p.weightGram,
    ...(p.options ? { options: p.options } : {}),
    available,
    warehouseCities: [...cities],
    existingTitles: existing,
    ...(highlights.trim() ? { sellerHighlights: highlights.trim().slice(0, 300) } : {}),
  };
}

export const SEO_SCHEMA: Schema = obj({
  channels: arr(
    obj({
      channel: str("Marketplace tujuan.", { enum: SEO_CHANNELS }),
      title: str("Judul SEO untuk marketplace ini, dalam batas karakternya."),
      description: str("Deskripsi siap tempel: pembuka, poin keunggulan dengan '-', spesifikasi, pengiriman, ajakan beli."),
      keywords: arr(str(), "5 sampai 8 kata kunci pencarian Bahasa Indonesia."),
    }),
    "Satu entri per marketplace yang diminta.",
  ),
  rationale: str("1-2 kalimat mengapa struktur judul dan kata kunci ini membantu pencarian."),
});

export function buildSeoPrompt(input: ReturnType<typeof buildSeoInput>) {
  return [
    "Anda spesialis SEO & copywriting e-commerce Indonesia untuk Drack Omni. Buat judul dan deskripsi listing yang ramah SEO, alami dibaca pembeli, dan jujur (jangan mengarang spesifikasi yang tidak ada di data).",
    "Buat satu versi untuk setiap marketplace berikut:",
    ...SEO_CHANNELS.map((c) => `- ${c}: ${GUIDE[c]} Batas judul ${SEO_TITLE_LIMIT[c]} karakter.`),
    "Judul baru tidak boleh identik dengan judul yang sudah ada. Deskripsi pakai baris baru dan poin '-'.",
    "Data produk:",
    JSON.stringify(input),
  ].join("\n");
}

/** Cut a title at a word boundary within `limit` characters. */
export function fitTitle(title: string, limit: number) {
  const t = title.replace(/\s+/g, " ").trim();
  if (t.length <= limit) return { title: t, trimmed: false };
  const cut = t.slice(0, limit + 1);
  const at = cut.lastIndexOf(" ");
  return { title: (at > limit * 0.6 ? cut.slice(0, at) : t.slice(0, limit)).replace(/[\s,.;:/|-]+$/, ""), trimmed: true };
}

export function sanitizeSeo(raw: unknown, fallbackTitle: string): { rationale: string; channels: SeoChannelCopy[] } {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const list = Array.isArray(r.channels) ? r.channels : [];
  const channels: SeoChannelCopy[] = [];
  for (const ch of SEO_CHANNELS) {
    const hit = list.find((x) => x && typeof x === "object" && (x as Record<string, unknown>).channel === ch) as Record<string, unknown> | undefined;
    if (!hit) continue;
    const limit = SEO_TITLE_LIMIT[ch];
    const fit = fitTitle(cleanText(hit.title, 400, fallbackTitle), limit);
    channels.push({ channel: ch, title: fit.title, titleLimit: limit, trimmed: fit.trimmed, description: cleanText(hit.description, SEO_DESCRIPTION_LIMIT), keywords: cleanList(hit.keywords, 8, 60) });
  }
  return { rationale: cleanText(r.rationale, 400), channels };
}

export function mockSeo(input: ReturnType<typeof buildSeoInput>) {
  const base = `${input.name} ${input.category}`;
  return {
    channels: SEO_CHANNELS.map((c) => ({
      channel: c,
      title: c === "tokopedia" ? `${input.name} Original Siap Kirim` : `${base} Original Siap Kirim dari ${input.warehouseCities[0] ?? "Gudang"} Garansi Resmi`,
      description: `${input.name} pilihan tepat untuk kebutuhan harian.\n\nKeunggulan:\n- Barang original\n- Dikirim dari ${input.warehouseCities.join(", ") || "gudang kami"}\n- Berat ${input.weightGram} gram\n\nPesan sekarang, dikirim di hari yang sama.`,
      keywords: [input.name.toLowerCase(), input.category.toLowerCase(), "original", "siap kirim", "murah"],
    })),
    rationale: "Kata kunci utama di awal judul, lalu kategori dan keunggulan agar mudah ditemukan.",
  };
}
