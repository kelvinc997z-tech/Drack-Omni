import { ArrowRight, Check, CircleCheck, Link2, ScanSearch, X } from "lucide-react";
import Link from "next/link";
import { decideMappingAction, suggestMappingAction } from "@/app/ai-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AiPending, LiveStepper, SelectAll, StepSignal } from "@/components/ai/ai-client";
import { AiDisabledNotice, AiLabel, AiMeta, QuotaNote } from "@/components/ai/ai-ui";
import { AiApprovalNote, AiToolChip } from "@/components/ai/tools";
import { HowItWorks } from "@/components/how-it-works";
import type { Step } from "@/components/stepper";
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
  accepted: { label: "Disimpan", cls: "bg-success-soft text-success" },
  rejected: { label: "Ditolak", cls: "bg-danger-soft text-danger" },
};

const STEPS: Step[] = [
  { label: "Cari pasangan", hint: "AI membaca listing yang belum punya master SKU dan mencarikan pasangannya di katalog Anda." },
  { label: "Periksa", hint: "Cek setiap saran: SKU yang diusulkan, seberapa yakin AI, dan alasannya. Belum ada yang berubah." },
  { label: "Simpan mapping", hint: "Saran yang Anda terima disimpan sebagai mapping biasa; stok listing itu ikut disinkron." },
];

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
  const accepted = run?.items.filter((i) => i.status === "accepted") ?? [];
  const step = !run || run.items.length === 0 ? 0 : pending.length ? 1 : 2;
  const complete = !!run && run.items.length > 0 && pending.length === 0;

  return (
    <>
      <PageHeader leading={<AiToolChip id="mapping" />} title="Mapping SKU" subtitle="AI mencarikan master SKU untuk listing yang belum di-mapping, dari judul, harga dan atribut. Anda yang menerima atau menolak." />
      <AiDisabledNotice status={status} role={role} />

      <section id="langkah" aria-label="Alur Mapping SKU" className="card scroll-mt-24 space-y-4 p-4 md:p-5">
        <LiveStepper key={`${run?.id ?? "none"}-${step}-${pending.length}`} steps={STEPS} current={step} complete={complete} label="Langkah Mapping SKU" />
        <AiApprovalNote />
        <HowItWorks
          items={[
            <>AI membaca maksimal {MAX_LISTINGS} listing aktif tanpa master SKU (judul, harga, SKU penjual) dan katalog Anda (SKU, nama, kategori, harga).</>,
            <>Setiap saran punya angka <b>Yakin</b>: seberapa cocok menurut AI. 85% ke atas biasanya aman; di bawah 65% cek dengan teliti.</>,
            "Saran yang Anda terima disimpan seperti mapping manual di halaman Listing, lalu stok listing itu ikut disinkron. Saran yang ditolak tidak mengubah apa pun.",
          ]}
        />
      </section>

      <Card className="mt-4" icon={<ScanSearch />} title="1. Cari pasangan" description={`${number(unmapped)} listing aktif belum di-mapping.`}>
        <ActionForm action={suggestMappingAction} className="space-y-3 p-4 md:p-5" inlineError>
          <StepSignal step={0} busy="AI sedang mencocokkan listing dengan katalog. Biasanya 10–40 detik." />
          {unmapped === 0 ? (
            <p className="flex items-center gap-2 text-sm"><CircleCheck aria-hidden className="size-4 text-success" /> Semua listing aktif sudah punya master SKU. Tidak ada yang perlu dicarikan.</p>
          ) : (
            <p className="text-sm">AI akan mencari pasangan untuk maksimal {number(Math.min(unmapped, MAX_LISTINGS))} listing. Hasilnya muncul di langkah 2 untuk Anda periksa.</p>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {status.enabled && canEdit && unmapped > 0 ? (
              <SubmitButton className="btn-primary max-sm:w-full" icon={<Link2 aria-hidden className="size-4" />}>{run ? "Cari pasangan lagi" : "Cari pasangan SKU"}</SubmitButton>
            ) : (
              <button type="button" className="btn-primary max-sm:w-full" disabled>
                <Link2 aria-hidden className="size-4" /> Cari pasangan SKU
              </button>
            )}
            <span className="text-xs text-muted">Biasanya 10–40 detik.</span>
          </div>
          {!canEdit && <p className="text-sm text-muted">Peran Anda tidak boleh mengubah mapping.</p>}
          <QuotaNote {...quota} />
          <AiPending text="AI sedang mencocokkan listing. Biasanya 10–40 detik; biarkan halaman ini terbuka." looking={["Judul, harga dan SKU penjual tiap listing", "Nama, kategori, harga dan varian di katalog Anda"]} />
        </ActionForm>
      </Card>

      {accepted.length > 0 && (
        <div role="status" className="card mt-4 flex flex-wrap items-center justify-between gap-3 p-4 md:p-5">
          <p className="flex items-start gap-2 text-sm">
            <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
            <span><b className="font-semibold">{number(accepted.length)} listing sudah di-mapping.</b> Pesanan dan stok listing itu sekarang memakai master SKU yang dipilih.</span>
          </p>
          <Link href="/listings" className="btn btn-sm">Lihat di Listing <ArrowRight aria-hidden className="size-4" /></Link>
        </div>
      )}

      <Card className="mt-4" icon={<Link2 />} title="2. Periksa saran" description={run ? <AiMeta at={run.createdAt} by={run.createdBy} model={run.model} /> : "Saran AI muncul di sini setelah langkah 1."} actions={run?.items.length ? <AiLabel>Dibuat oleh AI, periksa sebelum menerima</AiLabel> : undefined}>
        {!run ? (
          <Empty title="Belum ada saran">Tekan Cari pasangan SKU di langkah 1. Setiap saran datang dengan angka Yakin dan alasannya.</Empty>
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
                      <label htmlFor="thr" className="label">Jalan pintas: terima semua yang yakin minimal (%)</label>
                      <input id="thr" name="threshold" type="number" min={50} max={100} defaultValue={DEFAULT_ACCEPT_THRESHOLD} className="input w-28" aria-describedby="thr-hint" />
                    </div>
                    <SubmitButton className="btn" icon={<Check aria-hidden className="size-4" />}>Terima yang yakin</SubmitButton>
                    <p id="thr-hint" className="hint w-full">Saran dengan angka Yakin sama atau di atas angka ini langsung disimpan sebagai mapping.</p>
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
                          <th className="num">Yakin</th>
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
                                <span className={`font-semibold ${confTone(s.confidence)}`}>Yakin {s.confidence}%</span>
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
                    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border p-4 md:p-5">
                      <p className="mr-auto text-xs text-muted">3. Simpan: yang diterima menjadi mapping listing; yang ditolak tidak mengubah apa pun.</p>
                      <SubmitButton name="op" value="reject" className="btn max-sm:flex-1" icon={<X aria-hidden className="size-4" />}>Tolak yang dipilih</SubmitButton>
                      <SubmitButton name="op" value="accept" className="btn-primary max-sm:flex-1" icon={<Check aria-hidden className="size-4" />}>Simpan mapping yang dipilih</SubmitButton>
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
