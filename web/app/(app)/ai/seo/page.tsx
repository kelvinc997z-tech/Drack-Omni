import { PenLine, Search, Type } from "lucide-react";
import { applySeoTitleAction, seoAction } from "@/app/ai-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AiPending, CopyButton, LiveStepper, StepSignal } from "@/components/ai/ai-client";
import { AiDisabledNotice, AiLabel, AiMeta, QuotaNote } from "@/components/ai/ai-ui";
import { AiApprovalNote, AiToolChip } from "@/components/ai/tools";
import { HowItWorks } from "@/components/how-it-works";
import type { Step } from "@/components/stepper";
import { Card, ChannelBadge, Empty, PageHeader } from "@/components/ui";
import { aiStatus } from "@/lib/ai/config";
import { aiQuotaUsed } from "@/lib/ai/run";
import { SEO_DESCRIPTION_LIMIT, SEO_TITLE_LIMIT } from "@/lib/ai/seo";
import { readAi } from "@/lib/ai/store";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { CHANNEL_LABEL, number } from "@/lib/format";

const STEPS: Step[] = [
  { label: "Pilih produk", hint: "Pilih master SKU yang ingin dibuatkan judul dan deskripsi." },
  { label: "Minta saran", hint: "AI menulis satu judul dan deskripsi per marketplace, dalam batas karakter masing-masing." },
  { label: "Salin atau terapkan", hint: "Salin teksnya ke Seller Center, atau terapkan judul ke listing di Drack Omni saja." },
];

/** "Judul 85 / 120 karakter" with a small track, red when over the channel's limit. */
function CharMeter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const over = used > limit;
  const pct = Math.min(100, Math.round((used / limit) * 100));
  return (
    <div className="min-w-40">
      <p className={`text-xs tabular-nums ${over ? "font-semibold text-danger" : "text-muted"}`}>
        {label} {number(used)} / {number(limit)} karakter{over ? " (melebihi batas)" : ""}
      </p>
      <div aria-hidden className="soft-inset mt-1 h-1.5 overflow-hidden rounded-full">
        <div className={`h-full rounded-full ${over ? "bg-danger" : pct > 90 ? "bg-warning" : "bg-primary"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default async function AiSeoPage({ searchParams }: { searchParams: Promise<{ sku?: string }> }) {
  const db = await getDB();
  const { role, tenantId } = await requireAccess("ai.use");
  const sp = await searchParams;
  const status = aiStatus();
  const quota = await aiQuotaUsed(tenantId);
  const canEdit = can(role, "products.edit");
  const products = db.products;
  const product = products.find((p) => p.sku === sp.sku) ?? null;
  const run = product ? (readAi(db).seo ?? []).find((r) => r.sku === product.sku) : undefined;
  const listingsOn = (channel: string) =>
    product ? db.listings.filter((l) => l.sku === product.sku && db.stores.find((s) => s.id === l.storeId)?.channel === channel) : [];

  return (
    <>
      <PageHeader leading={<AiToolChip id="seo" />} title="SEO listing" subtitle="AI menulis judul dan deskripsi per marketplace dalam batas karakternya. Tidak ada yang dikirim ke marketplace." />
      <AiDisabledNotice status={status} role={role} />

      <section id="langkah" aria-label="Alur SEO listing" className="card scroll-mt-24 space-y-4 p-4 md:p-5">
        <LiveStepper key={`${product?.sku ?? "none"}-${run?.id ?? "none"}`} steps={STEPS} current={!product ? 0 : run ? 2 : 1} label="Langkah SEO listing" />
        <AiApprovalNote />
        <HowItWorks
          items={[
            "AI menerima nama, kategori, harga, berat, varian, stok tersedia, kota gudang, judul listing yang ada, dan keunggulan yang Anda ketik. Tidak ada HPP atau data toko.",
            <>Batas judul: Shopee {SEO_TITLE_LIMIT.shopee}, TikTok Shop {SEO_TITLE_LIMIT.tiktok}, Tokopedia {SEO_TITLE_LIMIT.tokopedia} karakter. Judul yang terlalu panjang dipotong agar muat.</>,
            "Salin: teks masuk ke clipboard untuk ditempel di Seller Center. Terapkan: judul listing di Drack Omni saja yang berganti; marketplace tidak berubah dan impor listing berikutnya menimpanya lagi.",
          ]}
        />
      </section>

      <Card className="mt-4" icon={<Search />} title="1. Pilih produk">
        <form action="/ai/seo" className="flex flex-wrap items-end gap-3 p-4 md:p-5">
          <div className="min-w-64 flex-1">
            <label htmlFor="seo-sku" className="label">Produk (master SKU)</label>
            <select id="seo-sku" name="sku" defaultValue={product?.sku ?? ""} className="input w-full">
              <option value="">Pilih produk</option>
              {products.map((p) => (
                <option key={p.sku} value={p.sku}>{p.sku} · {p.name}</option>
              ))}
            </select>
          </div>
          <button className="btn-soft max-sm:w-full">Pilih</button>
        </form>
        {product && (
          <ActionForm action={seoAction} className="space-y-3 border-t border-border p-4 md:p-5" inlineError>
            <StepSignal step={1} busy="AI sedang menulis judul dan deskripsi. Biasanya 10–40 detik." />
            <h3 className="text-[15px] font-semibold">2. Minta saran untuk {product.name}</h3>
            <input type="hidden" name="sku" value={product.sku} />
            <div>
              <label htmlFor="seo-hl" className="label">Keunggulan atau kata kunci tambahan (opsional)</label>
              <textarea id="seo-hl" name="highlights" maxLength={300} rows={2} className="input w-full" placeholder="Misal: bahan katun combed 30s, jahitan rapi, cocok untuk kerja" />
              <p className="hint">Dikirim ke AI bersama nama, kategori, harga, berat, varian, stok tersedia dan judul listing yang ada.</p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {status.enabled ? (
                <SubmitButton className="btn-primary max-sm:w-full" icon={<PenLine aria-hidden className="size-4" />}>{run ? "Tulis ulang" : "Tulis judul & deskripsi"}</SubmitButton>
              ) : (
                <button type="button" className="btn-primary max-sm:w-full" disabled><PenLine aria-hidden className="size-4" /> Tulis judul & deskripsi</button>
              )}
              <span className="text-xs text-muted">Biasanya 10–40 detik.</span>
            </div>
            <QuotaNote {...quota} />
            <AiPending text="AI sedang menulis. Biasanya 10–40 detik; biarkan halaman ini terbuka." looking={["Nama, kategori, harga, berat dan varian produk", "Judul listing yang sudah ada dan keunggulan yang Anda ketik"]} />
          </ActionForm>
        )}
      </Card>

      {product && (
        <Card className="mt-4" icon={<Type />} title={`3. Salin atau terapkan: ${product.name}`} description={run ? <AiMeta at={run.createdAt} by={run.createdBy} model={run.model} /> : undefined} actions={run ? <AiLabel>Dibuat oleh AI, periksa sebelum dipakai</AiLabel> : undefined}>
          {!run ? (
            <Empty title="Belum ada saran">Tekan Tulis judul & deskripsi di atas. Hasil per marketplace muncul di sini.</Empty>
          ) : (
            <div className="divide-y divide-border">
              {run.rationale && <p className="p-4 text-sm text-muted md:p-5">{run.rationale}</p>}
              {run.channels.map((c) => {
                const existing = listingsOn(c.channel);
                return (
                  <section key={c.channel} aria-label={CHANNEL_LABEL[c.channel]} className="space-y-3 p-4 md:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 font-semibold"><ChannelBadge channel={c.channel} /> </h3>
                      <div className="flex flex-wrap gap-4">
                        <CharMeter label="Judul" used={c.title.length} limit={SEO_TITLE_LIMIT[c.channel]} />
                        <CharMeter label="Deskripsi" used={c.description.length} limit={SEO_DESCRIPTION_LIMIT} />
                      </div>
                    </div>
                    {c.trimmed && <p className="text-xs text-muted">Judul dipotong agar muat dalam batas {CHANNEL_LABEL[c.channel]}.</p>}
                    <p className="soft-inset rounded-md px-3 py-2 text-[15px] font-semibold break-words">{c.title}</p>
                    <div className="flex flex-wrap gap-2">
                      <CopyButton text={c.title} label="Judul" />
                      <CopyButton text={c.description} label="Deskripsi" />
                      {canEdit && existing.length > 0 && (
                        <ActionForm action={applySeoTitleAction} confirm={`Ganti judul ${existing.length} listing ${CHANNEL_LABEL[c.channel]} di Drack Omni? Judul di marketplace tidak berubah, dan impor listing berikutnya menimpanya lagi.`}>
                          <input type="hidden" name="runId" value={run.id} />
                          <input type="hidden" name="channel" value={c.channel} />
                          <SubmitButton className="btn btn-sm">Terapkan judul ke {number(existing.length)} listing di Drack Omni</SubmitButton>
                        </ActionForm>
                      )}
                    </div>
                    <details>
                      <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-primary md:min-h-8">Lihat deskripsi</summary>
                      <p className="mt-2 text-sm whitespace-pre-line">{c.description}</p>
                    </details>
                    {c.keywords.length > 0 && (
                      <p className="flex flex-wrap gap-1.5 text-sm">
                        <span className="text-muted">Kata kunci:</span>
                        {c.keywords.map((k) => <span key={k} className="tag bg-surface-3 text-neutral-strong">{k}</span>)}
                      </p>
                    )}
                    {existing.length > 0 && <p className="text-xs text-muted">Judul sekarang: {existing[0].title}</p>}
                  </section>
                );
              })}
            </div>
          )}
        </Card>
      )}
    </>
  );
}
