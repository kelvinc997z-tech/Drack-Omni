import { CircleCheck, CircleX, History, Send, ShieldCheck } from "lucide-react";
import { decidePoAction, submitPoApprovalAction } from "@/app/approval-actions";
import { ActionForm, FormAlert, SubmitButton } from "@/components/action-form";
import { Card } from "@/components/ui";
import { APPROVAL_STATE_LABEL, approvalReason, approvalSettings, approveBlock, effectiveState, type ApprovalActor, type ApprovalEvent } from "@/lib/approvals";
import { ROLE_LABEL } from "@/lib/auth/roles";
import { dateTime, rupiah } from "@/lib/format";
import type { DB, PurchaseOrder } from "@/lib/types";

const TONE = { pending: "bg-warning-soft text-warning", approved: "bg-success-soft text-success", rejected: "bg-danger-soft text-danger" } as const;

/** Approval state of a PO as a tag (nothing when the PO has no approval and needs none). */
export function PoApprovalTag({ db, po }: { db: DB; po: PurchaseOrder }) {
  if (po.status !== "draft") return null;
  const state = effectiveState(po);
  if (state) return <span className={`tag whitespace-nowrap ${TONE[state]}`}>{APPROVAL_STATE_LABEL[state]}</span>;
  if (approvalReason(db, po)) return <span className="tag whitespace-nowrap bg-surface-3 text-neutral-strong">Perlu persetujuan</span>;
  return null;
}

/** Whether "Pesan ke pemasok" is allowed now (approvals off, not needed, or approved as it is). */
export function canPlace(db: DB, po: PurchaseOrder) {
  return !approvalReason(db, po) || effectiveState(po) === "approved";
}

const ACTION_LABEL: Record<ApprovalEvent["action"], string> = { submit: "Diajukan", approve: "Disetujui", reject: "Ditolak", reset: "Kembali menunggu" };

export function ApprovalTrail({ log }: { log: ApprovalEvent[] }) {
  if (!log.length) return null;
  return (
    <ol className="divide-y divide-border">
      {[...log].reverse().map((e, i) => (
        <li key={i} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2.5 text-sm md:px-5">
          <span className="font-semibold">{ACTION_LABEL[e.action]}</span>
          <span className="text-neutral-strong">{e.role === "system" ? "Sistem" : `${e.by} (${ROLE_LABEL[e.role]})`}</span>
          <span className="text-xs text-muted tabular-nums">{dateTime(e.at)}</span>
          {e.note && <span className="basis-full text-muted">{e.note}</span>}
        </li>
      ))}
    </ol>
  );
}

/**
 * Approval card on a draft PO: why it needs approval, its state, the submit / approve / reject actions
 * the user may take, and the audit trail. Renders nothing while approvals are off and the PO has no history.
 */
export function PoApprovalPanel({ db, po, actor, total }: { db: DB; po: PurchaseOrder; actor: ApprovalActor; total: number }) {
  const s = approvalSettings(db);
  const reason = approvalReason(db, po);
  const state = effectiveState(po);
  const a = po.approval;
  if (po.status !== "draft" && !a) return null;
  if (po.status === "draft" && !reason && !a) return null;
  const block = approveBlock(db, po, actor);
  const draft = po.status === "draft";
  const changedAfterApproval = a?.state === "approved" && state === "pending";

  return (
    <Card icon={<ShieldCheck />} title="Persetujuan" description={reason ? `${reason}. Owner${s.adminCanApprove ? " atau Admin" : ""} menyetujui sebelum PO dipesan.` : "Riwayat persetujuan PO ini."} className="mt-4" id="persetujuan">
      <div className="space-y-3 p-4 md:p-5">
        {draft && (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Status:</span>
            {state ? <span className={`tag ${TONE[state]}`}>{APPROVAL_STATE_LABEL[state]}</span> : <span className="tag bg-surface-3 text-neutral-strong">Belum diajukan</span>}
            {a && state === "pending" && <span className="text-muted">sejak {dateTime(a.requestedAt)}, diajukan {a.requestedBy.name}</span>}
            {a?.decidedBy && state !== "pending" && <span className="text-muted">oleh {a.decidedBy.name}, {dateTime(a.decidedAt!)}</span>}
          </p>
        )}
        {changedAfterApproval && <FormAlert tone="warning">PO diubah setelah disetujui (barang, harga, pemasok atau gudang). Perlu disetujui lagi sebelum dipesan.</FormAlert>}
        {state === "rejected" && a?.reason && <FormAlert>Ditolak: {a.reason}. Ubah PO lalu ajukan lagi.</FormAlert>}

        {draft && reason && (!state || state === "rejected") && (
          <ActionForm action={submitPoApprovalAction} inlineError className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="id" value={po.id} />
            <div className="min-w-56 flex-1">
              <label htmlFor="appr-note" className="label">Catatan untuk penyetuju <span className="font-normal text-muted">(opsional)</span></label>
              <input id="appr-note" name="note" maxLength={200} className="input w-full" placeholder="Mis. stok habis minggu depan" />
            </div>
            <SubmitButton icon={<Send aria-hidden className="size-4" />}>Ajukan persetujuan ({rupiah(total)})</SubmitButton>
          </ActionForm>
        )}

        {draft && state === "pending" && !block && (
          <div className="grid gap-3 sm:grid-cols-2">
            <ActionForm action={decidePoAction} inlineError className="space-y-2">
              <input type="hidden" name="id" value={po.id} />
              <input type="hidden" name="op" value="approve" />
              <label htmlFor="appr-ok" className="label">Catatan <span className="font-normal text-muted">(opsional)</span></label>
              <input id="appr-ok" name="note" maxLength={200} className="input w-full" />
              <SubmitButton className="btn-primary w-full" icon={<CircleCheck aria-hidden className="size-4" />}>Setujui {rupiah(total)}</SubmitButton>
            </ActionForm>
            <ActionForm action={decidePoAction} inlineError className="space-y-2">
              <input type="hidden" name="id" value={po.id} />
              <input type="hidden" name="op" value="reject" />
              <label htmlFor="appr-no" className="label">Alasan penolakan</label>
              <input id="appr-no" name="note" required minLength={3} maxLength={200} className="input w-full" placeholder="Mis. kurangi jumlahnya" />
              <SubmitButton className="btn-danger w-full" icon={<CircleX aria-hidden className="size-4" />}>Tolak</SubmitButton>
            </ActionForm>
          </div>
        )}
        {draft && state === "pending" && block && <p className="text-sm text-muted">{block}.</p>}
        {draft && state === "approved" && <p className="text-sm text-success">Sudah disetujui. PO bisa dipesan ke pemasok.</p>}
      </div>
      {a?.log.length ? (
        <div className="border-t border-border">
          <p className="flex items-center gap-2 px-4 pt-3 text-xs font-semibold tracking-[0.07em] text-muted uppercase md:px-5">
            <History aria-hidden className="size-3.5" />
            Riwayat
          </p>
          <ApprovalTrail log={a.log} />
        </div>
      ) : null}
    </Card>
  );
}
