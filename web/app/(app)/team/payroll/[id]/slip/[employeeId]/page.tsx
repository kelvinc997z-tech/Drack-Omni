import { notFound } from "next/navigation";
import { PrintButton } from "@/components/fulfilment/print-button";
import { PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { businessNameOf } from "@/lib/auth/tenants";
import { getDB } from "@/lib/data";
import { dateOnly, number } from "@/lib/format";
import { LINE_LABEL, PAY_TYPE_LABEL, RATE_UNIT, RUN_STATUS_LABEL } from "@/lib/team/payroll";
import { readTeam } from "@/lib/team/store";
import { hoursLabel, periodLabel } from "@/lib/team/time";

/** Payslip (slip gaji), A5, black on white in every theme. "Unduh PDF" is the browser's print dialog. */
export default async function PayslipPage({ params }: { params: Promise<{ id: string; employeeId: string }> }) {
  const { id, employeeId } = await params;
  const { tenantId } = await requireAccess("team.manage");
  const db = await getDB();
  const run = readTeam(db).payrollRuns.find((r) => r.id === id);
  const i = run?.items.find((x) => x.employeeId === employeeId);
  if (!run || !i) notFound();
  const business = businessNameOf(tenantId) || db.settings.businessName || "";
  const plus = i.lines.filter((l) => l.kind === "tunjangan" || l.kind === "bonus");
  const minus = i.lines.filter((l) => l.kind === "potongan" || l.kind === "kasbon");
  const row = (label: string, value: number, sign = "") => (
    <tr>
      <td className="py-1 pr-3">{label}</td>
      <td className="py-1 text-right tabular-nums">{sign}{number(value)}</td>
    </tr>
  );

  return (
    <div className="mx-auto max-w-3xl">
      <style>{"@media print { @page { size: A5; margin: 10mm; } }"}</style>
      <div className="no-print">
        <PageHeader title={`Slip gaji ${i.name}`} subtitle="Untuk PDF, pilih Simpan sebagai PDF di dialog cetak." back={{ href: `/team/payroll/${run.id}`, label: `Kembali ke gaji ${periodLabel(run.period)}` }} actions={<PrintButton label="Cetak / Unduh PDF" />} />
      </div>
      <article className="mx-auto max-w-xl rounded-md border border-border bg-white p-6 text-sm text-black shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-black/30 pb-3">
          <div>
            <p className="text-lg font-semibold">{business || "-"}</p>
            <p className="text-black/70">Slip gaji {periodLabel(run.period)}</p>
          </div>
          <div className="text-right">
            <p className="font-mono text-xs">{run.number}</p>
            {run.status !== "paid" && <p className="mt-1 text-xs font-semibold uppercase">{RUN_STATUS_LABEL[run.status]}, belum dibayar</p>}
            {run.paidDate && <p className="text-xs">Dibayar {dateOnly(`${run.paidDate}T12:00:00+07:00`)}</p>}
          </div>
        </header>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-b border-black/30 py-3">
          <dt className="text-black/70">Nama</dt><dd className="font-semibold">{i.name}</dd>
          <dt className="text-black/70">Posisi</dt><dd>{i.position || "-"}</dd>
          <dt className="text-black/70">Jenis gaji</dt><dd>{PAY_TYPE_LABEL[i.payType]}, Rp{number(i.rate)} {RATE_UNIT[i.payType]}</dd>
          <dt className="text-black/70">Kehadiran</dt><dd>{i.daysPresent} hari, {hoursLabel(i.workedMinutes)} (lembur {hoursLabel(i.overtimeMinutes)}), telat {i.lateCount}×, cuti/sakit/izin {i.leaveDays} hari</dd>
          {i.bankAccount && <><dt className="text-black/70">Rekening</dt><dd>{i.bankName} {i.bankAccount}</dd></>}
        </dl>
        <table className="mt-3 w-full">
          <tbody>
            {row(i.payType === "monthly" && i.eligibleDays < i.periodDays ? `Gaji pokok (${i.eligibleDays}/${i.periodDays} hari)` : "Gaji pokok", i.base)}
            {row(`Lembur ${hoursLabel(i.overtimeMinutes)} × Rp${number(i.overtimeRate)}`, i.overtimePay)}
            {plus.map((l) => <tr key={l.id}><td className="py-1 pr-3">{LINE_LABEL[l.kind]}: {l.label}</td><td className="py-1 text-right tabular-nums">{number(l.amount)}</td></tr>)}
            <tr className="border-t border-black/40 font-semibold"><td className="py-1 pr-3">Gaji kotor</td><td className="py-1 text-right tabular-nums">{number(i.gross)}</td></tr>
            {minus.map((l) => <tr key={l.id}><td className="py-1 pr-3">{LINE_LABEL[l.kind]}: {l.label}</td><td className="py-1 text-right tabular-nums">−{number(l.amount)}</td></tr>)}
            <tr className="border-t-2 border-black text-base font-bold"><td className="py-2 pr-3">Gaji bersih diterima (Rp)</td><td className="py-2 text-right tabular-nums">{number(i.net)}</td></tr>
          </tbody>
        </table>
        <p className="mt-4 text-xs text-black/70">Potongan PPh21/BPJS, bila ada, diisi manual oleh pemberi kerja.</p>
        <div className="mt-8 grid grid-cols-2 gap-6 text-center text-xs">
          <div><p>Diterima oleh</p><p className="mt-12 border-t border-black/50 pt-1">{i.name}</p></div>
          <div><p>Disetujui oleh</p><p className="mt-12 border-t border-black/50 pt-1">{run.approvedBy ?? " "}</p></div>
        </div>
      </article>
    </div>
  );
}
