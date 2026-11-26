import { Check, Link2, ScanSearch, X } from "lucide-react";
import Link from "next/link";
import { decideMappingAction, suggestMappingAction } from "@/app/ai-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AiPending, SelectAll } from "@/components/ai/ai-client";
import { AiDisabledNotice, AiLabel, AiMeta, QuotaNote } from "@/components/ai/ai-ui";
import { Card, ChannelBadge, Empty, PageHeader } from "@/components/ui";
import { aiStatus } from "@/lib/ai/config";
import { aiQuotaUsed } from "@/lib/ai/run";
import { DEFAULT_ACCEPT_THRESHOLD, MAX_LISTINGS } from "@/lib/ai/sku-mapping";
import { readAi } from "@/lib/ai/store";
import type { MappingSuggestion } from "@/lib/ai/types";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { number, rupiah } from "@/lib/format";

const MATCH_LABEL: Record<MappingSuggestion["matchType"], string> = { EXACT_MATCH: "Sama persis", VARIANT_MATCH: "Varian", BUNDLE_PRIMARY: "Bundle", REVIEW_NEEDED: "Perlu dicek" };
const STATUS: Record<MappingSuggestion["status"], { label: string; cls: string }> = {
  pending: { label: "Menunggu", cls: "bg-surface-3 text-neutral-strong" },
  accepted: { label: "Diterapkan", cls: "bg-success-soft text-success" },
  rejected: { label: "Ditolak", cls: "bg-danger-soft text-danger" },
};

function confTone(c: number) {
  return c >= 85 ? "text-success" : c >= 65 ? "text-warning" : "text-danger";
}

export default async function AiMappingPage() {
  const db = await getDB();
  const { role, tenantId } = await requireAccess("ai.use");
  const status = aiStatus();
  const quota = await aiQuotaUsed(tenantId);
  const canEdit = can(role, "products.edit");
  const run = readAi(db).mapping;
  const unmapped = db.listings.filter((l) => !l.sku && l.status === "active").length;
  const pending = run?.items.filter((i) => i.status === "pending") ?? [];

  return (
    <>
      <PageHeader title="Mapping SKU dengan AI" subtitle="AI mencocokkan listing yang belum di-mapping dengan master SKU dari judul, harga dan atribut. Anda menerima atau menolak setiap saran; yang diterima memakai mapping biasa." />
      <AiDisabledNotice status={status} />
      <Card icon={<ScanSearch />} title="Minta saran" description={`${number(unmapped)} listing aktif belum di-mapping. Maksimal ${MAX_LISTINGS} listing per analisis; dikirim: judul, harga, SKU penjual dan katalog (SKU, nama, kategori, harga).`}>
        <ActionForm action={suggestMappingAction} className="space-y-3 p-4 md:p-5" inlineError>
          <div className="flex flex-wrap items-center gap-3">
            {status.enabled && canEdit && unmapped > 0 ? (
              <SubmitButton icon={<Link2 aria-hidden className="size-4" />}>Cari saran mapping</SubmitButton>
            ) : (
              <button type="button" className="btn-primary" disabled>
                <Link2 aria-hidden className="size-4" /> Cari saran mapping
              </button>
            )}
            <QuotaNote {...quota} />
            {unmapped === 0 && <span className="text-sm text-muted">Semua listing aktif sudah di-mapping.</span>}
          </div>
          <AiPending />
        </ActionForm>
      </Card>

      <Card className="mt-4" icon={<Link2 />} title="Saran AI" description={run ? <AiMeta at={run.createdAt} by={run.createdBy} model={run.model} /> : undefined} actions={run?.items.length ? <AiLabel>Dibuat oleh AI, periksa sebelum menerima</AiLabel> : undefined}>
        {!run ? (
          <Empty title="Belum ada saran">Tekan Cari saran mapping. Saran muncul di sini dengan tingkat keyakinan dan alasannya.</Empty>
        ) : (
          <>
            <p className="p-4 text-[15px] md:p-5">{run.summary}</p>
            {run.items.length === 0 ? (
              <Empty title="Tidak ada saran">AI tidak menemukan padanan yang layak. Mapping manual di halaman <Link href="/listings?filter=unmapped" className="text-primary underline">Listing</Link>.</Empty>
            ) : (
              <>
                {canEdit && pending.length > 0 && (
                  <ActionForm action={decideMappingAction} className="flex flex-wrap items-end gap-3 border-y border-border px-4 py-3 md:px-5">
                    <input type="hidden" name="runId" value={run.id} />
                    <input type="hidden" name="op" value="accept_above" />
                    <div>
                      <label htmlFor="thr" className="label">Terima semua dengan keyakinan minimal (%)</label>
                      <input id="thr" name="threshold" type="number" min={50} max={100} defaultValue={DEFAULT_ACCEPT_THRESHOLD} className="input w-28" />
                    </div>
                    <SubmitButton className="btn" icon={<Check aria-hidden className="size-4" />}>Terima di atas ambang</SubmitButton>
                  </ActionForm>
                )}
                <ActionForm action={decideMappingAction}>
                  <input type="hidden" name="runId" value={run.id} />
                  {canEdit && pending.length > 0 && (
                    <div className="px-4 py-2 md:px-5">
                      <SelectAll name="ids" label="Pilih semua yang menunggu" />
                    </div>
                  )}
                  <div className="overflow-x-auto">
                    <table className="table table-hover">
                      <thead>
                        <tr>
                          <th className="w-10"><span className="sr-only">Pilih</span></th>
                          <th>Listing</th>
                          <th>Saran SKU</th>
                          <th className="num">Keyakinan</th>
                          <th>Alasan</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {run.items.map((s) => {
                          const store = db.stores.find((x) => x.id === s.storeId);
                          const listing = db.listings.find((l) => l.id === s.listingId);
                          const product = db.products.find((p) => p.sku === s.sku);
                          return (
                            <tr key={s.listingId}>
                              <td>
                                <label className="grid min-h-11 place-items-center md:min-h-0">
                                  <span className="sr-only">Pilih {s.title}</span>
                                  <input type="checkbox" name="ids" value={s.listingId} disabled={!canEdit || s.status !== "pending"} className="size-4 accent-primary" />
                                </label>
                              </td>
                              <td className="min-w-56">
                                <div className="flex items-center gap-2">
                                  {store && <ChannelBadge channel={store.channel} compact />}
                                  <span className="font-semibold">{s.title}</span>
                                </div>
                                <div className="text-xs text-muted">{store?.name ?? "-"}{listing ? ` · ${rupiah(listing.price)}` : ""}</div>
                              </td>
                              <td className="min-w-44">
                                <span className="code font-semibold">{s.sku}</span>
                                <div className="text-xs text-muted">{product ? `${product.name} · ${rupiah(product.price)}` : "SKU sudah tidak ada"}</div>
                              </td>
                              <td className="num whitespace-nowrap">
                                <span className={`font-semibold ${confTone(s.confidence)}`}>{s.confidence}%</span>
                                <div className="text-xs text-muted">{MATCH_LABEL[s.matchType]}</div>
                              </td>
                              <td className="min-w-52 text-sm">{s.reason}</td>
                              <td className="whitespace-nowrap">
                                <span className={`tag ${STATUS[s.status].cls}`}>{STATUS[s.status].label}</span>
                                {s.note && <div className="text-xs text-muted">{s.note}</div>}
                                {s.decidedBy && <div className="text-xs text-muted">oleh {s.decidedBy}</div>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {canEdit && pending.length > 0 && (
                    <div className="flex flex-wrap justify-end gap-3 border-t border-border p-4 md:p-5">
                      <SubmitButton name="op" value="reject" className="btn" icon={<X aria-hidden className="size-4" />}>Tolak yang dipilih</SubmitButton>
                      <SubmitButton name="op" value="accept" icon={<Check aria-hidden className="size-4" />}>Terima yang dipilih</SubmitButton>
                    </div>
                  )}
                </ActionForm>
              </>
            )}
          </>
        )}
      </Card>
    </>
  );
}
