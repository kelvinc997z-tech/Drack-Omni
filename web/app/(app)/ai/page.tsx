import { ArrowRight, CircleCheck, CircleX, History, Inbox, ListChecks, ScrollText } from "lucide-react";
import Link from "next/link";
import { analyzeQueueAction, executePlanAction } from "@/app/ai-actions";
import { ActionForm, FormAlert, SubmitButton } from "@/components/action-form";
import { AiPending, LiveStepper, PlanRunBar, RevealAfterRun, SelectAll, StepSignal, type RunGroup } from "@/components/ai/ai-client";
import { AiDisabledNotice, AiLabel, AiMeta, QuotaNote } from "@/components/ai/ai-ui";
import { AiApprovalNote, AiToolChip, AiToolsIntro } from "@/components/ai/tools";
import { HowItWorks } from "@/components/how-it-works";
import type { Step } from "@/components/stepper";
import { Card, ChannelBadge, Empty, PageHeader, StatusBadge } from "@/components/ui";
import { aiStatus } from "@/lib/ai/config";
import { agentCandidates, checkAction, DECISION_LABEL, EXECUTABLE, MAX_CANDIDATES, PLAN_TTL_MS } from "@/lib/ai/order-agent";
import { aiQuotaUsed } from "@/lib/ai/run";
import { readAi } from "@/lib/ai/store";
import type { AgentAction, AgentDecision, AgentPlan, AgentPriority } from "@/lib/ai/types";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { orderChannel } from "@/lib/fulfilment/common";
import { dateTime, number, STATUS_LABEL } from "@/lib/format";
import type { DB } from "@/lib/types";

const STEPS: Step[] = [
  { label: "Analisis antrean", hint: "AI membaca pesanan yang menunggu beserta stok di gudangnya, lalu menyusun usulan." },
  { label: "Tinjau usulan", hint: "Periksa usulan per pesanan, lalu centang yang ingin dijalankan. Belum ada yang berubah." },
  { label: "Jalankan", hint: "Setujui di jendela konfirmasi. Hanya pesanan yang dicentang yang diproses." },
  { label: "Hasil", hint: "Lihat pesanan yang berhasil dan yang gagal, beserta langkah berikutnya." },
];

/** Groups in the plan, in the order staff work: ship first, then hand over, then payments, holds last. */
const GROUPS: { decision: AgentDecision; title: string; note: string }[] = [
  { decision: "ARRANGE_SHIPMENT", title: "Atur pengiriman", note: "Perlu Diproses → Siap Kirim. Pengiriman diatur dan resi disiapkan." },
  { decision: "HAND_TO_COURIER", title: "Serahkan ke kurir", note: "Siap Kirim → Dalam Pengiriman. Stok fisik berkurang." },
  { decision: "CONFIRM_PAYMENT", title: "Konfirmasi bayar", note: "Belum Bayar → Perlu Diproses. Stok direservasi untuk pesanan ini." },
  { decision: "HOLD", title: "Tahan", note: "AI menyarankan pesanan ini tidak diproses dulu. Cek manual di halaman pesanannya." },
];

const RUN_GROUPS: RunGroup[] = [
  { key: "ARRANGE_SHIPMENT", label: "Atur pengiriman", effect: "Status pesanan berubah ke Siap Kirim, pengiriman diatur di marketplace dan resi disiapkan." },
  { key: "HAND_TO_COURIER", label: "Serahkan ke kurir", effect: "Status berubah ke Dalam Pengiriman dan stok fisik di gudang berkurang." },
  { key: "CONFIRM_PAYMENT", label: "Konfirmasi bayar", effect: "Status berubah ke Perlu Diproses dan stok direservasi untuk pesanan itu." },
];

const PRIORITY: Record<AgentPriority, { label: string; cls: string }> = {
  HIGH: { label: "Prioritas tinggi", cls: "bg-warning-soft text-warning" },
  NORMAL: { label: "Prioritas normal", cls: "bg-surface-3 text-neutral-strong" },
  LOW: { label: "Prioritas rendah", cls: "bg-surface-3 text-muted" },
};

function freeStock(db: DB, sku: string, warehouseId: string) {
  const r = db.stock.find((s) => s.sku === sku && s.warehouseId === warehouseId);
  return r ? Math.max(0, r.onHand - r.reserved) : 0;
}

/** Plain next step for a failed or blocked action, from the reason the checker gave. */
function nextStep(message: string, orderId: string): { href: string; label: string } {
  if (/Stok .* tidak cukup/.test(message)) return { href: "/purchasing/restock", label: "Stok kurang: buat PO" };
  if (/belum di-mapping/.test(message)) return { href: "/listings?filter=unmapped", label: "Mapping listing dulu" };
  if (/Analisis ulang|24 jam/.test(message)) return { href: "#analisis", label: "Analisis lagi" };
  return { href: `/orders/${orderId}`, label: "Buka pesanan" };
}

export default async function AiAgentPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const db = await getDB();
  const { role, tenantId } = await requireAccess("ai.use");
  const { plan: planParam } = await searchParams;
  const status = aiStatus();
  const quota = await aiQuotaUsed(tenantId);
  const canRun = can(role, "orders.process");
  const ai = readAi(db);
  const plans = ai.plans ?? [];
  const plan = plans.find((p) => p.id === planParam) ?? plans[0];
  const audit = (ai.audit ?? []).filter((a) => a.feature === "agent").slice(0, 30);
  const queue = { to_process: 0, unpaid: 0, ready_to_ship: 0 };
  for (const o of db.orders) if (o.status in queue) queue[o.status as keyof typeof queue]++;
  const willSend = agentCandidates(db, { includeUnpaid: true, includeReady: true }).length;
  const queueEmpty = queue.to_process + queue.unpaid + queue.ready_to_ship === 0;
  const now = new Date().getTime();
  const expired = plan ? now - Date.parse(plan.createdAt) > PLAN_TTL_MS : false;
  const executed = plan?.actions.filter((a) => a.execution) ?? [];
  const step = !plan || expired ? 0 : executed.length ? 3 : 1;

  return (
    <>
      <PageHeader
        leading={<AiToolChip id="agent" />}
        title="Agent pesanan"
        subtitle="AI mengusulkan langkah berikutnya untuk tiap pesanan di antrean. Anda yang memilih dan menyetujui."
      />
      <AiDisabledNotice status={status} role={role} />
      <AiToolsIntro current="agent" open={!plan} />

      <section id="langkah" aria-label="Alur Agent pesanan" className="card scroll-mt-24 space-y-4 p-4 md:p-5">
        <LiveStepper key={`${plan?.id ?? "none"}-${step}-${executed.length}`} steps={STEPS} current={step} label="Langkah Agent pesanan" />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <AiApprovalNote />
        </div>
        <HowItWorks
          items={[
            <>AI membaca maksimal {MAX_CANDIDATES} pesanan terlama: status, kurir, kota pembeli, item dan stok di gudangnya. Nama, telepon dan alamat pembeli tidak dikirim.</>,
            "AI mengusulkan satu dari empat hal per pesanan: konfirmasi bayar, atur pengiriman, serahkan ke kurir, atau tahan.",
            "Anda mencentang usulan yang disetujui lalu menekan Jalankan. Sebelum diproses, setiap pesanan dicek ulang (status, mapping, stok).",
            "AI tidak pernah membatalkan pesanan dan tidak mengubah harga. Setiap aksi tercatat di riwayat pesanan dan di Log eksekusi.",
          ]}
        />
      </section>

      {/* Step 1 */}
      <Card id="analisis" className="mt-4 scroll-mt-24" icon={<ListChecks />} title="1. Analisis antrean" description="AI menyusun usulan. Belum ada pesanan yang berubah di langkah ini.">
        {queueEmpty ? (
          <Empty icon={<Inbox aria-hidden />} title="Tidak ada pesanan yang perlu diproses" action={<Link href="/orders" className="btn">Buka Pesanan</Link>}>
            Belum ada pesanan Belum Bayar, Perlu Diproses atau Siap Kirim. Pesanan baru masuk setelah ditarik dari marketplace atau dibuat manual.
          </Empty>
        ) : (
          <ActionForm action={analyzeQueueAction} className="space-y-4 p-4 md:p-5" inlineError>
            <StepSignal step={0} busy="AI sedang membaca antrean. Biasanya 10–40 detik." />
            <fieldset>
              <legend className="label">Pesanan yang dianalisis</legend>
              <ul className="space-y-1 text-sm">
                <li className="flex min-h-11 items-center gap-2 md:min-h-9">
                  <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
                  <span><b className="tabular-nums">{number(queue.to_process)}</b> Perlu Diproses (selalu disertakan)</span>
                </li>
                <li>
                  <label className="flex min-h-11 items-center gap-2 md:min-h-9">
                    <input type="checkbox" name="unpaid" value="1" className="size-4 accent-primary" />
                    <span>Sertakan <b className="tabular-nums">{number(queue.unpaid)}</b> Belum Bayar <span className="text-muted">(AI bisa mengusulkan konfirmasi bayar)</span></span>
                  </label>
                </li>
                <li>
                  <label className="flex min-h-11 items-center gap-2 md:min-h-9">
                    <input type="checkbox" name="ready" value="1" className="size-4 accent-primary" />
                    <span>Sertakan <b className="tabular-nums">{number(queue.ready_to_ship)}</b> Siap Kirim <span className="text-muted">(AI bisa mengusulkan serah ke kurir)</span></span>
                  </label>
                </li>
              </ul>
              {willSend > MAX_CANDIDATES && <p className="hint">Lebih dari {MAX_CANDIDATES} pesanan: {MAX_CANDIDATES} yang paling lama menunggu dianalisis dulu.</p>}
            </fieldset>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {status.enabled && canRun ? (
                <SubmitButton className="btn-primary max-sm:w-full" icon={<ListChecks aria-hidden className="size-4" />}>{plan ? "Analisis lagi" : "Analisis antrean"}</SubmitButton>
              ) : (
                <button type="button" className="btn-primary max-sm:w-full" disabled>
                  <ListChecks aria-hidden className="size-4" /> Analisis antrean
                </button>
              )}
              <span className="text-xs text-muted">Biasanya 10–40 detik.</span>
            </div>
            {!canRun && <p className="text-sm text-muted">Peran Anda tidak boleh memproses pesanan, jadi analisis tidak tersedia.</p>}
            <QuotaNote {...quota} />
            <AiPending
              text="AI sedang membaca antrean. Biasanya 10–40 detik; biarkan halaman ini terbuka."
              looking={["Status dan umur setiap pesanan", "Item, mapping SKU dan stok bebas di gudang pesanan", "Kurir dan kota pembeli (tanpa nama, telepon, alamat)"]}
            />
          </ActionForm>
        )}
      </Card>

      {plan && executed.length > 0 && <ResultCard db={db} plan={plan} />}
      {plan && (plan.actions.length === 0 || plan.actions.some((a) => !a.execution?.ok)) && <PlanCard db={db} plan={plan} canRun={canRun} expired={expired} />}

      <Card className="mt-4" icon={<History />} title="Riwayat" description="Rencana terakhir dan aksi yang dijalankan atas usulan AI.">
        {plans.length === 0 && audit.length === 0 ? (
          <Empty title="Belum ada riwayat">Riwayat rencana dan eksekusi muncul setelah analisis pertama.</Empty>
        ) : (
          <div className="grid gap-0 lg:grid-cols-2 lg:divide-x lg:divide-border">
            <div className="p-4 md:p-5">
              <h3 className="eyebrow mb-2">Rencana ({number(plans.length)})</h3>
              <ul className="divide-y divide-border text-sm">
                {plans.map((p) => {
                  const done = p.actions.filter((a) => a.execution?.ok).length;
                  return (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <Link href={`/ai?plan=${p.id}`} className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline md:min-h-8" aria-current={p.id === plan?.id ? "true" : undefined}>
                        {dateTime(p.createdAt)} WIB{p.id === plan?.id ? " (ditampilkan)" : ""}
                      </Link>
                      <span className="text-muted">
                        {number(p.actions.length)} pesanan · {number(done)} dijalankan · {p.createdBy}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="border-t border-border p-4 md:p-5 lg:border-t-0">
              <h3 className="eyebrow mb-2">Log eksekusi</h3>
              {audit.length === 0 ? (
                <p className="text-sm text-muted">Belum ada aksi yang dijalankan.</p>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {audit.map((a) => (
                    <li key={a.id} className="py-2">
                      <p>
                        <span className={a.ok ? "font-semibold text-success" : "font-semibold text-danger"}>{a.ok ? "Berhasil" : "Gagal"}</span> · {a.action} <span className="code">{a.target}</span>
                      </p>
                      <p className="text-xs text-muted">
                        {dateTime(a.at)} WIB · dijalankan oleh {a.by} atas usulan AI{a.ok ? "" : ` · ${a.message}`}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}

/** Step 4: what ran, what failed and why, with the next step for each failure. */
function ResultCard({ db, plan }: { db: DB; plan: AgentPlan }) {
  const done = plan.actions.filter((a) => a.execution);
  const ok = done.filter((a) => a.execution!.ok);
  const failed = done.filter((a) => !a.execution!.ok);
  return (
    <Card id="hasil" className="mt-4 scroll-mt-24 outline-none" icon={<CircleCheck />} title="4. Hasil" description={`${number(ok.length)} berhasil · ${number(failed.length)} gagal`}>
      <RevealAfterRun targetId="hasil" />
      <div className="grid gap-0 md:grid-cols-2 md:divide-x md:divide-border">
        <section aria-label="Berhasil" className="p-4 md:p-5">
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-success">
            <CircleCheck aria-hidden className="size-4" /> Berhasil ({number(ok.length)})
          </h3>
          {ok.length === 0 ? (
            <p className="text-sm text-muted">Belum ada yang berhasil dijalankan.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {ok.map((a) => {
                const o = db.orders.find((x) => x.id === a.orderId);
                return (
                  <li key={a.orderId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <Link href={`/orders/${a.orderId}`} className="code inline-flex min-h-11 items-center font-semibold text-primary hover:underline md:min-h-8">{a.externalOrderId}</Link>
                    <span className="flex items-center gap-2">
                      <span className="text-muted">{DECISION_LABEL[a.decision]}</span>
                      {o && <StatusBadge status={o.status} />}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <section aria-label="Gagal" className="border-t border-border p-4 md:border-t-0 md:p-5">
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-danger">
            <CircleX aria-hidden className="size-4" /> Gagal ({number(failed.length)})
          </h3>
          {failed.length === 0 ? (
            <p className="text-sm text-muted">Tidak ada yang gagal.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {failed.map((a) => {
                const next = nextStep(a.execution!.message, a.orderId);
                return (
                  <li key={a.orderId} className="py-2">
                    <p className="flex flex-wrap items-center gap-x-2">
                      <span className="code font-semibold">{a.externalOrderId}</span>
                      <span className="text-muted">{DECISION_LABEL[a.decision]}</span>
                    </p>
                    <p className="mt-0.5">{a.execution!.message}</p>
                    <Link href={next.href} className="mt-1 inline-flex min-h-11 items-center gap-1 font-semibold text-primary hover:underline md:min-h-8">
                      {next.label}
                      <ArrowRight aria-hidden className="size-4" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4 md:p-5">
        <p className="text-sm text-muted">Antrean berubah setelah dijalankan. Analisis lagi untuk usulan baru.</p>
        <a href="#analisis" className="btn">Analisis lagi</a>
      </div>
    </Card>
  );
}

/** Step 2 (and 3 through the run bar): the plan grouped by decision, each order with its reason. */
function PlanCard({ db, plan, canRun, expired }: { db: DB; plan: AgentPlan; canRun: boolean; expired: boolean }) {
  const why = (a: AgentAction) => (a.execution?.ok ? null : checkAction(db, a));
  const selectable = (a: AgentAction) => !a.execution?.ok && why(a) === null && !expired && canRun;
  const open = plan.actions.filter((a) => !a.execution?.ok);
  const nSelectable = plan.actions.filter(selectable).length;
  const groups = GROUPS.map((g) => ({ ...g, actions: plan.actions.filter((a) => a.decision === g.decision) })).filter((g) => g.actions.length);
  return (
    <Card className="mt-4" icon={<ScrollText />} title="2. Tinjau usulan" description={<AiMeta at={plan.createdAt} by={plan.createdBy} model={plan.model} />} actions={<AiLabel />}>
      <div className="space-y-3 p-4 md:p-5">
        <p className="text-[15px]">{plan.summary}</p>
        <ul className="flex flex-wrap gap-2" aria-label="Ringkasan usulan">
          {groups.map((g) => (
            <li key={g.decision} className={`tag ${g.decision === "HOLD" ? "bg-surface-3 text-neutral-strong" : "bg-primary-soft text-primary"}`}>
              {g.title} ({number(g.actions.length)})
            </li>
          ))}
        </ul>
        {plan.riskAlert && <FormAlert tone="warning">{plan.riskAlert}</FormAlert>}
        {expired && <FormAlert tone="warning">Usulan ini dibuat lebih dari 24 jam lalu dan tidak bisa dijalankan lagi. Tekan Analisis lagi di langkah 1.</FormAlert>}
      </div>
      {plan.actions.length === 0 ? (
        <Empty title="Tidak ada pesanan untuk diusulkan">Antrean yang dipilih kosong saat analisis. Centang Belum Bayar atau Siap Kirim di langkah 1 bila ingin ikut dianalisis.</Empty>
      ) : (
        <ActionForm action={executePlanAction}>
          <input type="hidden" name="planId" value={plan.id} />
          {nSelectable > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-y border-border px-4 py-2 md:px-5">
              <SelectAll name="pick" label="Pilih semua yang disarankan" />
              <span className="text-xs text-muted">{number(nSelectable)} dari {number(open.length)} usulan bisa dijalankan sekarang. Pesanan yang ditahan tidak ikut.</span>
            </div>
          )}
          {groups.map((g) => (
            <section key={g.decision} aria-labelledby={`grp-${g.decision}`} className="border-b border-border last:border-b-0">
              <header className="bg-surface-2/60 px-4 py-2.5 md:px-5">
                <h3 id={`grp-${g.decision}`} className="text-[15px] font-semibold">
                  {g.title} ({number(g.actions.length)})
                </h3>
                <p className="text-xs text-muted">{g.note}</p>
              </header>
              <ul className="divide-y divide-border">
                {g.actions.map((a) => {
                  const o = db.orders.find((x) => x.id === a.orderId);
                  const blocked = why(a);
                  const pickable = selectable(a);
                  const ch = o ? orderChannel(db, o) : null;
                  const target = a.decision !== "HOLD" ? EXECUTABLE[a.decision].to : null;
                  return (
                    <li key={a.orderId} className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-2 px-2 py-3 md:px-3 lg:grid-cols-[2.75rem_minmax(11rem,1fr)_minmax(12rem,1.2fr)_minmax(12rem,1fr)_minmax(14rem,1.6fr)] lg:gap-x-4">
                      <div className="row-span-4 lg:row-span-1">
                        {a.execution?.ok ? (
                          <span className="grid min-h-11 place-items-center text-success" title="Sudah dijalankan">
                            <CircleCheck aria-hidden className="size-5" />
                            <span className="sr-only">Sudah dijalankan</span>
                          </span>
                        ) : (
                          <label className="grid min-h-11 place-items-center">
                            <span className="sr-only">Pilih pesanan {a.externalOrderId}</span>
                            <input type="checkbox" name="pick" value={a.orderId} data-group={a.decision} disabled={!pickable} className="size-5 accent-primary" />
                          </label>
                        )}
                      </div>
                      <div className="min-w-0 pt-1.5">
                        {o ? <Link href={`/orders/${o.id}`} className="code font-semibold text-primary hover:underline">{a.externalOrderId}</Link> : <span className="code">{a.externalOrderId}</span>}
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                          {ch && <ChannelBadge channel={ch} />}
                          <span className={`tag ${PRIORITY[a.priority].cls}`}>{PRIORITY[a.priority].label}</span>
                        </div>
                        {o && <div className="mt-0.5 text-xs text-muted">{o.courier} · {o.buyerCity}</div>}
                      </div>
                      <div className="min-w-0 pt-1.5 text-sm">
                        {o ? (
                          o.items.map((i, idx) => (
                            <div key={idx} className="[overflow-wrap:anywhere]">
                              {i.sku ? <span className="code">{i.sku}</span> : <span className="font-semibold text-danger">Belum di-mapping</span>} ×{number(i.qty)}
                              {i.sku && <span className="text-muted"> · stok {number(freeStock(db, i.sku, o.warehouseId))}</span>}
                            </div>
                          ))
                        ) : (
                          <span className="text-muted">Pesanan sudah tidak ada</span>
                        )}
                      </div>
                      <div className="min-w-0 pt-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {o ? <StatusBadge status={o.status} /> : <span className="text-muted">-</span>}
                          {target && !a.execution?.ok && (
                            <>
                              <ArrowRight aria-label="menjadi" className="size-4 text-muted" />
                              <span className="tag border border-primary/40 bg-transparent text-primary">{STATUS_LABEL[target]}</span>
                            </>
                          )}
                        </div>
                        {o && o.status !== a.statusAtPlan && !a.execution?.ok && <div className="mt-1 text-xs text-warning">Saat analisis: {STATUS_LABEL[a.statusAtPlan]}</div>}
                      </div>
                      <div className="min-w-0 pt-1.5 text-sm">
                        <p><span className="sr-only">Alasan AI: </span>{a.reason}</p>
                        {a.execution && (
                          <p className={`mt-1 text-xs font-semibold ${a.execution.ok ? "text-success" : "text-danger"}`}>
                            {a.execution.ok ? "Berhasil" : "Gagal"}: {a.execution.message}
                          </p>
                        )}
                        {!a.execution && blocked && a.decision !== "HOLD" && <p className="mt-1 text-xs font-semibold text-warning">Belum bisa dijalankan: {blocked}</p>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {nSelectable > 0 && <PlanRunBar groups={RUN_GROUPS} step={2} never="AI tidak membatalkan pesanan, tidak mengubah harga, dan tidak menyentuh pesanan yang tidak Anda centang." />}
        </ActionForm>
      )}
    </Card>
  );
}
