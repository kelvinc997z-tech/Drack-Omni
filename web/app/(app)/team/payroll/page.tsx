import { Banknote, Calculator } from "lucide-react";
import Link from "next/link";
import { createRunAction } from "@/app/team-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { HowItWorks } from "@/components/how-it-works";
import { RunStatusTag } from "@/components/team/ui";
import { Card, Empty, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { number } from "@/lib/format";
import { runTotals } from "@/lib/team/payroll";
import { readTeam } from "@/lib/team/store";
import { jktDate, periodLabel, prevPeriod } from "@/lib/team/time";

export const metadata = { title: "Gaji tim | Drack Omni" };

export default async function PayrollPage() {
  await requireAccess("team.manage");
  const db = await getDB();
  const team = readTeam(db);
  const runs = [...team.payrollRuns].sort((a, b) => b.period.localeCompare(a.period));
  const thisPeriod = jktDate(new Date()).slice(0, 7);
  // Offer the last six months that have no run yet, last month first.
  const options: string[] = [];
  for (let p = thisPeriod, i = 0; i < 7; i++, p = prevPeriod(p)) if (!runs.some((r) => r.period === p)) options.push(p);
  const suggested = options.find((p) => p !== thisPeriod) ?? options[0];

  return (
    <>
      <PageHeader title="Gaji tim" subtitle="Hitung gaji per bulan dari absensi, tinjau, setujui, lalu tandai dibayar. Biaya gaji otomatis masuk Pengeluaran." />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <Card icon={<Banknote />} title="Penggajian" description={runs.length ? `${number(runs.length)} periode` : undefined}>
          {runs.length === 0 ? (
            <Empty title="Belum ada penggajian">Pilih bulan di samping lalu tekan Hitung gaji. Angka diambil dari absensi dan tarif tiap karyawan.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-hover">
                <thead>
                  <tr><th>Periode</th><th>Status</th><th className="num">Karyawan</th><th className="num">Gaji bersih (Rp)</th><th className="num">Biaya gaji (Rp)</th></tr>
                </thead>
                <tbody>
                  {runs.map((r) => {
                    const t = runTotals(r);
                    return (
                      <tr key={r.id}>
                        <td className="whitespace-nowrap">
                          <Link href={`/team/payroll/${r.id}`} className="font-medium text-primary hover:underline">{periodLabel(r.period)}</Link>
                          <div className="code text-xs text-muted">{r.number}</div>
                        </td>
                        <td><RunStatusTag status={r.status} /></td>
                        <td className="num">{number(r.items.length)}</td>
                        <td className="num">{number(t.net)}</td>
                        <td className="num">{number(t.cost)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card icon={<Calculator />} title="Hitung gaji" description="Membuat draft. Belum ada uang atau pengeluaran yang tercatat.">
          {team.employees.length === 0 ? (
            <Empty title="Belum ada karyawan" action={<Link href="/team" className="btn">Tambah karyawan</Link>}>Gaji dihitung untuk karyawan yang terdaftar.</Empty>
          ) : options.length === 0 ? (
            <Empty title="Semua bulan sudah dihitung">Buka penggajian di daftar untuk meninjau atau mengubahnya.</Empty>
          ) : (
            <ActionForm action={createRunAction} inlineError className="space-y-4 p-4 md:p-5">
              <div>
                <label htmlFor="run-period" className="label">Bulan</label>
                <select id="run-period" name="period" defaultValue={suggested} className="input w-full">
                  {options.map((p) => <option key={p} value={p}>{periodLabel(p)}{p === thisPeriod ? " (berjalan)" : ""}</option>)}
                </select>
              </div>
              <SubmitButton className="btn-primary w-full" icon={<Calculator aria-hidden className="size-4" />}>Hitung gaji</SubmitButton>
              <HowItWorks
                items={[
                  "Bulanan: tarif penuh, dihitung per hari kalender bila mulai kerja di tengah bulan.",
                  "Harian: tarif × hari hadir. Per jam: tarif × jam kerja normal.",
                  "Lembur: jam di atas jam kerja normal per hari × tarif lembur.",
                  "Tunjangan, bonus, potongan dan cicilan kasbon ditambahkan manual di langkah Tinjau.",
                  "Potongan PPh21/BPJS dimasukkan manual. Aplikasi tidak menghitung pajak atau BPJS.",
                ]}
              />
            </ActionForm>
          )}
        </Card>
      </div>
    </>
  );
}
