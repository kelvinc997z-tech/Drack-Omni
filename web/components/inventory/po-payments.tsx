import { HandCoins, Trash2 } from "lucide-react";
import { deleteSupplierPaymentAction, recordSupplierPaymentAction } from "@/app/finance-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PayStatusBadge } from "@/components/inventory/badges";
import { Card, Empty } from "@/components/ui";
import { dateOnly, dayKey, number, rupiah } from "@/lib/format";
import { PAY_METHOD_LABEL, PAY_METHODS, paymentsOf, type PoPayable } from "@/lib/inventory/payables";

/** Payments to the supplier for one PO. Rendered only for roles with finance.view; the form needs finance.manage. */
export function PoPayments({ payable: r, canManage }: { payable: PoPayable; canManage: boolean }) {
  const pays = [...paymentsOf(r.po)].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const today = dayKey(new Date());
  const left = Math.max(0, r.cap - r.paid);
  const suggested = r.outstanding || left;
  const cancelled = r.po.status === "cancelled";
  return (
    <Card
      icon={<HandCoins />}
      title="Pembayaran ke pemasok"
      description={
        cancelled
          ? "PO dibatalkan. Dana yang sudah dibayar perlu dikembalikan pemasok."
          : `Hutang dihitung dari ${r.basis === "ordered" ? "nilai PO yang dipesan" : "nilai barang yang sudah diterima"}. ${r.dueDate ? `Jatuh tempo ${dateOnly(`${r.dueDate}T12:00:00+07:00`)} (${r.termsDays ? `tempo ${r.termsDays} hari` : "tunai"}).` : "Jatuh tempo mulai dihitung saat barang diterima."}`
      }
      className="mt-4"
      actions={<PayStatusBadge status={r.status} overdue={r.overdue} />}
    >
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-b border-border px-4 py-4 text-sm sm:grid-cols-4 md:px-5">
        <div><dt className="eyebrow">Hutang saat ini</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{rupiah(r.payable)}</dd></div>
        <div><dt className="eyebrow">Sudah dibayar</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{rupiah(r.paid)}</dd></div>
        <div>
          <dt className="eyebrow">Sisa</dt>
          <dd className={`mt-1 text-lg font-semibold tabular-nums ${r.overdue ? "text-danger" : ""}`}>{rupiah(r.outstanding)}</dd>
          {r.overdue && r.daysLate ? <dd className="text-xs text-danger">Lewat {number(r.daysLate)} hari</dd> : null}
        </div>
        <div>
          <dt className="eyebrow">{r.refundDue ? "Perlu dikembalikan" : "Total PO"}</dt>
          <dd className={`mt-1 text-lg font-semibold tabular-nums ${r.refundDue ? "text-danger" : ""}`}>{rupiah(r.refundDue || r.cap)}</dd>
        </div>
      </dl>

      {pays.length === 0 ? (
        <Empty title="Belum ada pembayaran">{cancelled ? "Tidak ada dana yang tertahan di pemasok." : "Catat DP, cicilan, atau pelunasan di bawah."}</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Tanggal</th><th>Metode</th><th>Referensi</th><th>Catatan</th><th className="num">Nominal (Rp)</th>{canManage && <th><span className="sr-only">Hapus</span></th>}</tr></thead>
            <tbody>
              {pays.map((p) => (
                <tr key={p.id}>
                  <td className="text-xs whitespace-nowrap">{dateOnly(`${p.date}T12:00:00+07:00`)}<div className="text-muted">{p.createdBy}</div></td>
                  <td className="text-xs">{p.kind === "refund" ? "Refund dari pemasok" : PAY_METHOD_LABEL[p.method]}</td>
                  <td className="code text-xs">{p.reference || "-"}</td>
                  <td className="text-xs text-muted">{p.note || "-"}</td>
                  <td className={`num ${p.kind === "refund" ? "text-success" : ""}`}>{p.kind === "refund" ? "−" : ""}{number(p.amount)}</td>
                  {canManage && (
                    <td className="w-12">
                      <ActionForm action={deleteSupplierPaymentAction} confirm="Hapus catatan pembayaran ini?">
                        <input type="hidden" name="poId" value={r.po.id} />
                        <input type="hidden" name="paymentId" value={p.id} />
                        <SubmitButton className="btn-icon btn-ghost" aria-label={`Hapus pembayaran ${p.date}`} icon={<Trash2 aria-hidden className="size-4" />}>{null}</SubmitButton>
                      </ActionForm>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canManage && (r.refundDue > 0 || (!cancelled && r.po.status !== "draft" && r.status !== "paid")) && (
        <ActionForm action={recordSupplierPaymentAction} inlineError className="grid gap-3 border-t border-border p-4 sm:grid-cols-2 lg:grid-cols-[9rem_9rem_9rem_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end md:p-5">
          <input type="hidden" name="poId" value={r.po.id} />
          {r.refundDue > 0 && <input type="hidden" name="kind" value="refund" />}
          <div>
            <label htmlFor="pay-date" className="label">Tanggal</label>
            <input id="pay-date" name="date" type="date" max={today} defaultValue={today} required className="input w-full" />
          </div>
          <div>
            <label htmlFor="pay-amount" className="label">Nominal (Rp)</label>
            <input id="pay-amount" name="amount" inputMode="numeric" required defaultValue={(r.refundDue || suggested) || ""} className="input w-full text-right tabular-nums" />
          </div>
          <div>
            <label htmlFor="pay-method" className="label">Metode</label>
            <select id="pay-method" name="method" className="input w-full">{PAY_METHODS.map((m) => <option key={m} value={m}>{PAY_METHOD_LABEL[m]}</option>)}</select>
          </div>
          <div className="min-w-0">
            <label htmlFor="pay-ref" className="label">Referensi</label>
            <input id="pay-ref" name="reference" maxLength={80} placeholder="No. transfer / kuitansi" className="input w-full" />
          </div>
          <div className="min-w-0">
            <label htmlFor="pay-note" className="label">Catatan</label>
            <input id="pay-note" name="note" maxLength={200} placeholder={r.refundDue ? "Refund PO batal" : r.paid ? "Pelunasan / cicilan" : "DP"} className="input w-full" />
          </div>
          <SubmitButton className="btn-primary">{r.refundDue ? "Catat refund" : "Catat pembayaran"}</SubmitButton>
          {!r.refundDue && (
            <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2 lg:col-span-6 md:min-h-8">
              <input type="checkbox" name="confirmOverpay" value="1" className="size-4 accent-primary" />
              Izinkan lebih bayar (melebihi sisa PO {rupiah(left)})
            </label>
          )}
        </ActionForm>
      )}
    </Card>
  );
}
