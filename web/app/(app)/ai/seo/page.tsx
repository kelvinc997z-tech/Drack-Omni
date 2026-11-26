import { PenLine, Search, Type } from "lucide-react";
import { applySeoTitleAction, seoAction } from "@/app/ai-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AiPending, CopyButton } from "@/components/ai/ai-client";
import { AiDisabledNotice, AiLabel, AiMeta, QuotaNote } from "@/components/ai/ai-ui";
import { Card, ChannelBadge, Empty, PageHeader } from "@/components/ui";
import { aiStatus } from "@/lib/ai/config";
import { aiQuotaUsed } from "@/lib/ai/run";
import { SEO_TITLE_LIMIT } from "@/lib/ai/seo";
import { readAi } from "@/lib/ai/store";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { CHANNEL_LABEL, number } from "@/lib/format";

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
      <PageHeader title="Saran judul & deskripsi" subtitle="AI membuat judul dan deskripsi per marketplace dalam batas karakternya. Hanya saran: tidak ada yang dikirim ke marketplace." />
      <AiDisabledNotice status={status} />
      <Card icon={<Search />} title="Pilih produk">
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
          <button className="btn-soft">Buka</button>
        </form>
        {product && (
          <ActionForm action={seoAction} className="space-y-3 border-t border-border p-4 md:p-5" inlineError>
            <input type="hidden" name="sku" value={product.sku} />
            <div>
              <label htmlFor="seo-hl" className="label">Keunggulan atau kata kunci tambahan (opsional)</label>
              <textarea id="seo-hl" name="highlights" maxLength={300} rows={2} className="input w-full" placeholder="Misal: bahan katun combed 30s, jahitan rapi, cocok untuk kerja" />
              <p className="hint">Dikirim ke AI bersama nama, kategori, harga, berat, varian, stok tersedia dan judul listing yang ada.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {status.enabled ? (
                <SubmitButton icon={<PenLine aria-hidden className="size-4" />}>Saran judul & deskripsi</SubmitButton>
              ) : (
                <button type="button" className="btn-primary" disabled><PenLine aria-hidden className="size-4" /> Saran judul & deskripsi</button>
              )}
              <QuotaNote {...quota} />
            </div>
            <AiPending />
          </ActionForm>
        )}
      </Card>

      {product && (
        <Card className="mt-4" icon={<Type />} title={`Saran untuk ${product.name}`} description={run ? <AiMeta at={run.createdAt} by={run.createdBy} model={run.model} /> : undefined} actions={run ? <AiLabel>Dibuat oleh AI, periksa sebelum dipakai</AiLabel> : undefined}>
          {!run ? (
            <Empty title="Belum ada saran">Tekan Saran judul & deskripsi untuk produk ini.</Empty>
          ) : (
            <div className="divide-y divide-border">
              {run.rationale && <p className="p-4 text-sm text-muted md:p-5">{run.rationale}</p>}
              {run.channels.map((c) => {
                const existing = listingsOn(c.channel);
                return (
                  <section key={c.channel} aria-label={CHANNEL_LABEL[c.channel]} className="space-y-3 p-4 md:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 font-semibold"><ChannelBadge channel={c.channel} /> </h3>
                      <span className={`text-xs ${c.title.length > SEO_TITLE_LIMIT[c.channel] ? "text-danger" : "text-muted"}`}>
                        Judul {number(c.title.length)} / {number(c.titleLimit)} karakter{c.trimmed ? " (dipotong agar muat)" : ""}
                      </span>
                    </div>
                    <p className="soft-inset rounded-md px-3 py-2 text-[15px] font-semibold break-words">{c.title}</p>
                    <div className="flex flex-wrap gap-2">
                      <CopyButton text={c.title} label="Judul" />
                      <CopyButton text={c.description} label="Deskripsi" />
                      {canEdit && existing.length > 0 && (
                        <ActionForm action={applySeoTitleAction} confirm={`Ganti judul ${existing.length} listing ${CHANNEL_LABEL[c.channel]} di Drack Omni? Judul di marketplace tidak berubah, dan impor listing berikutnya menimpanya lagi.`}>
                          <input type="hidden" name="runId" value={run.id} />
                          <input type="hidden" name="channel" value={c.channel} />
                          <SubmitButton className="btn btn-sm">Terapkan ke {number(existing.length)} listing (lokal)</SubmitButton>
                        </ActionForm>
                      )}
                    </div>
                    <details>
                      <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-primary md:min-h-0">Deskripsi ({number(c.description.length)} karakter)</summary>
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
