import { Bot, History, ListChecks, Play, ScrollText } from "lucide-react";
import Link from "next/link";
import { analyzeQueueAction, executePlanAction } from "@/app/ai-actions";
import { ActionForm, FormAlert, SubmitButton } from "@/components/action-form";
import { AiDisabledNotice, AiLabel, AiMeta, QuotaNote } from "@/components/ai/ai-ui";
import { AiPending, SelectAll } from "@/components/ai/ai-client";
import { Card, Empty, PageHeader, StatusBadge } from "@/components/ui";
import { aiStatus } from "@/lib/ai/config";
import { agentCandidates, checkAction, DECISION_LABEL, MAX_CANDIDATES, PLAN_TTL_MS } from "@/lib/ai/order-agent";
import { aiQuotaUsed } from "@/lib/ai/run";
import { readAi } from "@/lib/ai/store";
import type { AgentAction, AgentDecision, AgentPlan, AgentPriority } from "@/lib/ai/types";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { dateTime, number, STATUS_LABEL } from "@/lib/format";
import type { DB } from "@/lib/types";

const DECISION_TONE: Record<AgentDecision, string> = {
  CONFIRM_PAYMENT: "bg-primary-soft text-primary",
  ARRANGE_SHIPMENT: "bg-primary-soft text-primary",
  HAND_TO_COURIER: "bg-info-soft text-info",
  HOLD: "bg-surface-3 text-neutral-strong",
};
const PRIORITY: Record<AgentPriority, { label: string; cls: string }> = {
  HIGH: { label: "Tinggi", cls: "bg-warning-soft text-warning" },
  NORMAL: { label: "Normal", cls: "bg-surface-3 text-neutral-strong" },
  LOW: { label: "Rendah", cls: "bg-surface-3 text-muted" },
};

function freeStock(db: DB, sku: string, warehouseId: string) {
  const r = db.stock.find((s) => s.sku === sku && s.warehouseId === warehouseId);
  return r ? Math.max(0, r.onHand - r.reserved) : 0;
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

  return (
    <>
      <PageHeader title="AI Agent Pesanan" subtitle="AI mengusulkan aksi per pesanan. Tidak ada yang dijalankan sebelum Anda memilih dan menyetujuinya. AI tidak pernah membatalkan pesanan atau mengubah harga." />
      <AiDisabledNotice status={status} />

      <Card icon={<Bot />} title="Analisis antrean" description={`Maksimal ${MAX_CANDIDATES} pesanan terlama dikirim ke AI, bersama stok tersedia dan gudangnya. Nama, telepon dan alamat pembeli tidak dikirim (kota saja).`}>
        <ActionForm action={analyzeQueueAction} className="space-y-3 p-4 md:p-5" inlineError>
          <p className="text-sm">
            Selalu: <b>{number(queue.to_process)}</b> pesanan Perlu Diproses.
          </p>
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <label className="inline-flex min-h-11 items-center gap-2 text-sm md:min-h-0">
              <input type="checkbox" name="unpaid" value="1" className="size-4 accent-primary" /> Sertakan Belum Bayar ({number(queue.unpaid)})
            </label>
            <label className="inline-flex min-h-11 items-center gap-2 text-sm md:min-h-0">
              <input type="checkbox" name="ready" value="1" className="size-4 accent-primary" /> Sertakan Siap Kirim ({number(queue.ready_to_ship)})
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {status.enabled && canRun ? (
              <SubmitButton icon={<ListChecks aria-hidden className="size-4" />}>Analisis antrean</SubmitButton>
            ) : (
              <button type="button" className="btn-primary" disabled>
                <ListChecks aria-hidden className="size-4" /> Analisis antrean
              </button>
            )}
            <QuotaNote {...quota} />
          </div>
          {willSend > MAX_CANDIDATES && <p className="text-xs text-muted">Antrean lebih dari {MAX_CANDIDATES} pesanan: yang terlama dianalisis dulu.</p>}
          <AiPending text="AI sedang menganalisis antrean. Biasanya 10 sampai 40 detik." />
        </ActionForm>
      </Card>

      {plan ? <PlanCard db={db} plan={plan} canRun={canRun} now={new Date().getTime()} /> : (
        <Card className="mt-4" icon={<ScrollText />} title="Rencana AI">
          <Empty title="Belum ada rencana">Tekan Analisis antrean untuk meminta usulan AI. Hasilnya muncul di sini untuk Anda periksa.</Empty>
        </Card>
      )}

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
                      <Link href={`/ai?plan=${p.id}`} className="min-h-11 content-center font-semibold text-primary hover:underline md:min-h-0" aria-current={p.id === plan?.id ? "true" : undefined}>
                        {dateTime(p.createdAt)} WIB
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

function PlanCard({ db, plan, canRun, now }: { db: DB; plan: AgentPlan; canRun: boolean; now: number }) {
  const expired = now - Date.parse(plan.createdAt) > PLAN_TTL_MS;
  const runnable = (a: AgentAction) => !a.execution?.ok && checkAction(db, a) === null;
  const nRunnable = plan.actions.filter(runnable).length;
  return (
    <Card className="mt-4" icon={<ScrollText />} title="Rencana AI" description={<AiMeta at={plan.createdAt} by={plan.createdBy} model={plan.model} />} actions={<AiLabel />}>
      <div className="space-y-3 p-4 md:p-5">
        <p className="text-[15px]">{plan.summary}</p>
        {plan.riskAlert && <FormAlert tone="warning">{plan.riskAlert}</FormAlert>}
        {expired && <FormAlert tone="warning">Rencana ini lebih dari 24 jam. Analisis ulang sebelum menjalankan.</FormAlert>}
      </div>
      {plan.actions.length === 0 ? (
        <Empty title="Tidak ada pesanan">Antrean yang dipilih kosong saat analisis.</Empty>
      ) : (
        <ActionForm action={executePlanAction} confirm="Jalankan aksi yang dipilih? Setiap aksi dicek ulang terhadap data terbaru sebelum dijalankan.">
          <input type="hidden" name="planId" value={plan.id} />
          <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border px-4 py-2 md:px-5">
            <SelectAll name="pick" label="Pilih semua yang bisa dijalankan" />
            <span className="text-xs text-muted">{number(nRunnable)} dari {number(plan.actions.length)} usulan bisa dijalankan sekarang</span>
          </div>
          <div className="overflow-x-auto">
            <table className="table table-hover">
              <thead>
                <tr>
                  <th className="w-10"><span className="sr-only">Pilih</span></th>
                  <th>Pesanan</th>
                  <th>Status sekarang</th>
                  <th>Item & stok tersedia</th>
                  <th>Usulan AI</th>
                  <th>Alasan</th>
                  <th>Hasil</th>
                </tr>
              </thead>
              <tbody>
                {plan.actions.map((a) => {
                  const o = db.orders.find((x) => x.id === a.orderId);
                  const why = a.execution?.ok ? null : checkAction(db, a);
                  const selectable = !a.execution?.ok && !why && !expired && canRun;
                  return (
                    <tr key={a.orderId}>
                      <td>
                        <label className="grid min-h-11 place-items-center md:min-h-0">
                          <span className="sr-only">Pilih pesanan {a.externalOrderId}</span>
                          <input type="checkbox" name="pick" value={a.orderId} disabled={!selectable} className="size-4 accent-primary" />
                        </label>
                      </td>
                      <td className="whitespace-nowrap">
                        {o ? <Link href={`/orders/${o.id}`} className="code font-semibold text-primary hover:underline">{a.externalOrderId}</Link> : <span className="code">{a.externalOrderId}</span>}
                        <div className="text-xs text-muted">{o ? `${o.courier} · ${o.buyerCity}` : "Pesanan sudah tidak ada"}</div>
                      </td>
                      <td className="whitespace-nowrap">
                        {o ? <StatusBadge status={o.status} /> : "-"}
                        {o && o.status !== a.statusAtPlan && <div className={`text-xs ${a.execution?.ok ? "text-muted" : "text-warning"}`}>Saat analisis: {STATUS_LABEL[a.statusAtPlan]}</div>}
                      </td>
                      <td className="min-w-44 text-sm">
                        {o?.items.map((i, idx) => (
                          <div key={idx}>
                            {i.sku ? <span className="code">{i.sku}</span> : <span className="font-semibold text-danger">Belum di-mapping</span>} ×{number(i.qty)}
                            {i.sku && <span className="text-muted"> · tersedia {number(freeStock(db, i.sku, o.warehouseId))}</span>}
                          </div>
                        ))}
                      </td>
                      <td className="whitespace-nowrap">
                        <span className={`tag ${DECISION_TONE[a.decision]}`}>{DECISION_LABEL[a.decision]}</span>
                        <div className="mt-1"><span className={`tag ${PRIORITY[a.priority].cls}`}>Prioritas {PRIORITY[a.priority].label.toLowerCase()}</span></div>
                      </td>
                      <td className="min-w-52 text-sm">{a.reason}</td>
                      <td className="min-w-44 text-sm">
                        {a.execution ? (
                          <>
                            <span className={a.execution.ok ? "font-semibold text-success" : "font-semibold text-danger"}>{a.execution.ok ? "Berhasil" : "Gagal"}</span>: {a.execution.message}
                            <div className="text-xs text-muted">{dateTime(a.execution.at)} WIB oleh {a.execution.by}</div>
                          </>
                        ) : why && a.decision !== "HOLD" ? (
                          <span className="text-warning">{why}</span>
                        ) : (
                          <span className="text-muted">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border p-4 md:p-5">
            <p className="text-xs text-muted">Hanya konfirmasi bayar, atur pengiriman dan serahkan ke kurir. Status, mapping dan stok dicek ulang sebelum setiap aksi.</p>
            <SubmitButton icon={<Play aria-hidden className="size-4" />}>Jalankan yang dipilih</SubmitButton>
          </div>
        </ActionForm>
      )}
    </Card>
  );
}
