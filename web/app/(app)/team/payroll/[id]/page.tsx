import { CircleCheck, Download, History, ListPlus, RefreshCw, Table2, Trash2, Undo2, Wallet } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addPayLineAction, deleteRunAction, removePayLineAction, runStepAction } from "@/app/team-actions";
import { ActionForm, FormAlert, SubmitButton } from "@/components/action-form";
import { Stepper } from "@/components/stepper";
import { RunStatusTag } from "@/components/team/ui";
import { Card, PageHeader, Stat, StatRow } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { dateOnly, dateTime, number, rupiah } from "@/lib/format";
import { advanceAvailable, LINE_LABEL, PAY_TYPE_LABEL, runTotals, salaryDuplicates } from "@/lib/team/payroll";
import { readTeam } from "@/lib/team/store";
import { hoursLabel, jktDate, periodLabel } from "@/lib/team/time";
import type { PayLineKind } from "@/lib/team/types";

const STEPS = [
  { label: "Hitung", hint: "Gaji pokok dan lembur dihitung dari absensi dan tarif." },
  { label: "Tinjau", hint: "Periksa angka, tambahkan tunjangan, bonus, potongan atau cicilan kasbon, lalu setujui." },
  { label: "Setujui", hint: "Angka dikunci. Buka lagi bila masih perlu diubah." },
  { label: "Bayar", hint: "Transfer gaji, lalu tandai dibayar. Biaya gaji masuk Pengeluaran kategori gaji." },
];
const day = (d: string) => dateOnly(`${d}T12:00:00+07:00`);
const ADD_KINDS: PayLineKind[] = ["tunjangan", "bonus", "potongan", "kasbon"];

export default async function PayrollRunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAccess("team.manage");
  const db = await getDB();
  const team = readTeam(db);
  const run = team.payrollRuns.find((r) => r.id === id);
  if (!run) notFound();
  const t = runTotals(run);
  const today = jktDate(new Date());
  const step = run.status === "draft" ? 1 : 3;
  const dups = run.status === "paid" ? [] : salaryDuplicates(db, run, today);
  const forgotten = run.items.filter((i) => i.forgotten > 0);
  const draft = run.status === "draft";
  const expense = run.expenseId ? (db.expenses ?? []).find((e) => e.id === run.expenseId) : undefined;

  return (
    <>
      <PageHeader
        title={`Gaji ${periodLabel(run.period)}`}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <RunStatusTag status={run.status} />
            <span className="code">{run.number}</span> · {number(run.items.length)} karyawan · dihitung {dateTime(run.createdAt)} oleh {run.createdBy}
          </span>
        }
        back={{ href: "/team/payroll", label: "Semua penggajian" }}
        actions={
          <a href={`/team/payroll/${run.id}/export`} className="btn" download>
            <Download aria-hidden className="size-4" />
            Unduh CSV
          </a>
        }
      />

      <Card icon={<Wallet />} title="Langkah penggajian" id="langkah">
        <div className="space-y-4 p-4 md:p-5">
          <Stepper steps={STEPS} current={step} complete={run.status === "paid"} label="Langkah penggajian" />
          <p className="text-sm text-muted">Potongan PPh21/BPJS dimasukkan manual sebagai baris potongan. Aplikasi tidak menghitung pajak atau BPJS.</p>
          {forgotten.length > 0 && draft && (
            <FormAlert tone="warning">
              {forgotten.map((i) => `${i.name} (${i.forgotten})`).join(", ")} punya absen tanpa jam pulang, dihitung 0 jam. <Link href="/team/attendance" className="font-semibold underline">Koreksi di Absensi</Link>, lalu Hitung ulang.
            </FormAlert>
          )}

          {draft && (
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
              <ActionForm action={runStepAction}>
                <input type="hidden" name="id" value={run.id} />
                <SubmitButton name="op" value="approve" className="btn-primary" icon={<CircleCheck aria-hidden className="size-4" />}>Setujui {rupiah(t.net)}</SubmitButton>
              </ActionForm>
              <ActionForm action={runStepAction}>
                <input type="hidden" name="id" value={run.id} />
                <SubmitButton name="op" value="recompute" className="btn" icon={<RefreshCw aria-hidden className="size-4" />}>Hitung ulang dari absensi</SubmitButton>
              </ActionForm>
              <ActionForm action={deleteRunAction} confirm="Hapus draft penggajian ini? Baris manual ikut terhapus." className="ml-auto">
                <input type="hidden" name="id" value={run.id} />
                <SubmitButton className="btn-ghost" icon={<Trash2 aria-hidden className="size-4" />}>Hapus draft</SubmitButton>
              </ActionForm>
            </div>
          )}

          {run.status === "approved" && (
            <div className="space-y-3 border-t border-border pt-4">
              <p className="text-sm">Disetujui {run.approvedBy} pada {dateTime(run.approvedAt!)}. Transfer gaji bersih ke tiap karyawan, lalu tandai dibayar.</p>
              <ActionForm action={runStepAction} inlineError className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="id" value={run.id} />
                <div>
                  <label htmlFor="pay-date" className="label">Tanggal bayar</label>
                  <input id="pay-date" name="paidDate" type="date" required defaultValue={today} max={today} className="input" />
                </div>
                {dups.length > 0 && (
                  <div className="basis-full space-y-2">
                    <FormAlert tone="warning">
                      Sudah ada {dups.length} pengeluaran gaji yang dicatat manual di bulan ini: {dups.map((e) => `${day(e.date)} ${rupiah(e.amount)}${e.note ? ` (${e.note})` : ""}`).join("; ")}. Menandai dibayar menambah biaya gaji {rupiah(t.cost)} lagi. Bila itu gaji yang sama, hapus dulu di <Link href="/finance/expenses" className="font-semibold underline">Pengeluaran</Link> agar laba rugi tidak menghitungnya dua kali.
                    </FormAlert>
                    <label className="flex min-h-11 items-center gap-2 text-sm">
                      <input type="checkbox" name="confirmDuplicates" value="1" className="size-5 accent-primary" />
                      Sudah saya cek, pengeluaran itu bukan gaji periode ini
                    </label>
                  </div>
                )}
                <SubmitButton name="op" value="pay" className="btn-primary" icon={<Wallet aria-hidden className="size-4" />}>Tandai dibayar</SubmitButton>
                <SubmitButton name="op" value="reopen" className="btn-ghost" icon={<Undo2 aria-hidden className="size-4" />}>Buka lagi sebagai draft</SubmitButton>
              </ActionForm>
              <p className="hint">Yang masuk Pengeluaran adalah biaya gaji: gaji kotor dikurangi potongan ({rupiah(t.cost)}). Cicilan kasbon tetap dihitung sebagai biaya gaji karena uangnya sudah diterima karyawan saat kasbon.</p>
            </div>
          )}

          {run.status === "paid" && (
            <p className="border-t border-border pt-4 text-sm">
              Dibayar {run.paidDate ? day(run.paidDate) : "-"}, ditandai {run.paidBy}. {expense ? <>Biaya gaji {rupiah(expense.amount)} tercatat di <Link href="/finance/expenses" className="font-semibold text-primary hover:underline">Pengeluaran</Link> (kategori gaji).</> : "Tidak ada biaya gaji yang tercatat (total 0 atau pengeluarannya sudah dihapus)."}
            </p>
          )}
        </div>
      </Card>

      <StatRow className="mt-4">
        <Stat label="Gaji pokok + lembur" value={rupiah(t.base + t.overtime)} hint={`Lembur ${rupiah(t.overtime)}`} />
        <Stat label="Tunjangan & bonus" value={rupiah(t.allowances)} />
        <Stat label="Potongan & kasbon" value={rupiah(t.deductions + t.kasbon)} hint={`Kasbon ${rupiah(t.kasbon)}`} />
        <Stat label="Gaji bersih (ditransfer)" value={rupiah(t.net)} tone="good" hint={`Biaya gaji ${rupiah(t.cost)}`} />
      </StatRow>

      <Card icon={<Table2 />} title="Rincian per karyawan" className="mt-4">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Karyawan</th><th className="num">Hadir</th><th className="num">Jam kerja</th><th className="num">Telat</th>
                <th className="num">Pokok (Rp)</th><th className="num">Lembur (Rp)</th><th className="num">+ Tunj./bonus (Rp)</th><th className="num">− Potongan (Rp)</th><th className="num">− Kasbon (Rp)</th><th className="num">Bersih (Rp)</th><th><span className="sr-only">Slip</span></th>
              </tr>
            </thead>
            <tbody>
              {run.items.map((i) => (
                <tr key={i.employeeId}>
                  <td className="min-w-44">
                    <span className="font-medium">{i.name}</span>
                    <div className="text-xs text-muted">{PAY_TYPE_LABEL[i.payType]} {number(i.rate)}{i.payType === "monthly" && i.eligibleDays < i.periodDays ? ` · ${i.eligibleDays}/${i.periodDays} hari` : ""}</div>
                  </td>
                  <td className="num">{number(i.daysPresent)}{i.leaveDays ? <div className="text-xs text-muted">+{i.leaveDays} cuti/sakit/izin</div> : null}</td>
                  <td className="num whitespace-nowrap">{hoursLabel(i.workedMinutes)}{i.overtimeMinutes ? <div className="text-xs text-muted">lembur {hoursLabel(i.overtimeMinutes)}</div> : null}</td>
                  <td className={`num ${i.lateCount ? "text-warning" : ""}`}>{i.lateCount ? `${i.lateCount}×` : "-"}</td>
                  <td className="num">{number(i.base)}</td>
                  <td className="num">{number(i.overtimePay)}</td>
                  <td className="num">{number(i.gross - i.base - i.overtimePay)}</td>
                  <td className="num">{number(i.deductions)}</td>
                  <td className="num">{number(i.kasbon)}</td>
                  <td className="num font-semibold">{number(i.net)}</td>
                  <td className="text-right"><Link href={`/team/payroll/${run.id}/slip/${i.employeeId}`} className="btn btn-sm">Slip</Link></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4}>Total</td>
                <td className="num">{number(t.base)}</td><td className="num">{number(t.overtime)}</td><td className="num">{number(t.allowances)}</td><td className="num">{number(t.deductions)}</td><td className="num">{number(t.kasbon)}</td><td className="num font-semibold">{number(t.net)}</td><td />
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      {draft && (
        <Card icon={<ListPlus />} title="Tunjangan, bonus, potongan, kasbon" description="Baris manual per karyawan. Tetap ada saat Hitung ulang." className="mt-4">
          <ul className="divide-y divide-border">
            {run.items.map((i) => {
              const avail = advanceAvailable(team, i.employeeId, run.id) - i.kasbon;
              return (
                <li key={i.employeeId} className="px-4 py-3 md:px-5">
                  <details className="group">
                    <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 text-sm md:min-h-9">
                      <span className="font-medium">{i.name}</span>
                      <span className="text-muted">{i.lines.length ? `${i.lines.length} baris` : "Belum ada baris"}{avail > 0 ? ` · sisa kasbon ${rupiah(avail)}` : ""}</span>
                      <span className="ml-auto text-primary group-open:hidden">Ubah</span>
                    </summary>
                    {i.lines.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {i.lines.map((l) => (
                          <li key={l.id} className="flex items-center gap-3 text-sm">
                            <span className="w-28 shrink-0 text-muted">{LINE_LABEL[l.kind]}</span>
                            <span className="min-w-0 flex-1">{l.label}</span>
                            <span className={`tabular-nums ${l.kind === "potongan" || l.kind === "kasbon" ? "text-danger" : ""}`}>{l.kind === "potongan" || l.kind === "kasbon" ? "−" : "+"}{number(l.amount)}</span>
                            <ActionForm action={removePayLineAction}>
                              <input type="hidden" name="id" value={run.id} />
                              <input type="hidden" name="employeeId" value={i.employeeId} />
                              <input type="hidden" name="lineId" value={l.id} />
                              <SubmitButton className="btn btn-sm btn-icon" aria-label={`Hapus ${l.label}`} icon={<Trash2 aria-hidden className="size-4" />}>{null}</SubmitButton>
                            </ActionForm>
                          </li>
                        ))}
                      </ul>
                    )}
                    <ActionForm action={addPayLineAction} inlineError className="mt-3 grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)_9rem_auto] sm:items-end">
                      <input type="hidden" name="id" value={run.id} />
                      <input type="hidden" name="employeeId" value={i.employeeId} />
                      <div>
                        <label htmlFor={`lk-${i.employeeId}`} className="label">Jenis</label>
                        <select id={`lk-${i.employeeId}`} name="kind" className="input w-full">
                          {ADD_KINDS.map((k) => <option key={k} value={k} disabled={k === "kasbon" && avail <= 0}>{LINE_LABEL[k]}</option>)}
                        </select>
                      </div>
                      <div>
                        <label htmlFor={`ll-${i.employeeId}`} className="label">Keterangan</label>
                        <input id={`ll-${i.employeeId}`} name="label" maxLength={80} className="input w-full" placeholder="Mis. uang makan, PPh21 (manual)" />
                      </div>
                      <div>
                        <label htmlFor={`la-${i.employeeId}`} className="label">Nominal (Rp)</label>
                        <input id={`la-${i.employeeId}`} name="amount" inputMode="numeric" required className="input w-full tabular-nums" />
                      </div>
                      <SubmitButton className="btn">Tambah</SubmitButton>
                    </ActionForm>
                  </details>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Card icon={<History />} title="Riwayat" className="mt-4">
        <ol className="divide-y divide-border">
          {[...run.log].reverse().map((l, i) => (
            <li key={i} className="px-4 py-2.5 text-sm md:px-5">
              <b>{l.action}</b> <span className="text-muted">oleh {l.by}, {dateTime(l.at)}</span>
              {l.note && <p className="text-xs text-neutral-strong">{l.note}</p>}
            </li>
          ))}
        </ol>
      </Card>
    </>
  );
}
