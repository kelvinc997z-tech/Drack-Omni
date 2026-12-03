import { HandCoins, KeyRound, UserRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addAdvanceAction, setPinAction } from "@/app/team-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { EmployeeForm } from "@/components/team/ui";
import { Card, Empty, PageHeader, Stat, StatRow } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { builtInUsers, listUsers } from "@/lib/auth/user-admin";
import { demoLoginEnabled } from "@/lib/auth/users";
import { getDB } from "@/lib/data";
import { dateOnly, number, rupiah } from "@/lib/format";
import { recapFor } from "@/lib/team/attendance";
import { advanceBalance } from "@/lib/team/payroll";
import { readTeam } from "@/lib/team/store";
import { hoursLabel, jktDate, periodLabel } from "@/lib/team/time";
import { withTenant } from "@/lib/tenant";

export default async function EmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tenantId } = await requireAccess("team.manage");
  const db = await getDB();
  const team = readTeam(db);
  const e = team.employees.find((x) => x.id === id);
  if (!e) notFound();
  const users = withTenant(tenantId, () => [...builtInUsers(demoLoginEnabled()), ...listUsers()]);
  const now = new Date().getTime();
  const today = jktDate(now);
  const period = today.slice(0, 7);
  const r = recapFor(team, e, period, now);
  const balance = advanceBalance(team, e.id);
  const advances = team.advances.filter((a) => a.employeeId === e.id).sort((a, b) => b.date.localeCompare(a.date));
  const repaid = team.payrollRuns.filter((run) => run.status === "paid").map((run) => ({ run, amount: run.items.find((i) => i.employeeId === e.id)?.kasbon ?? 0 })).filter((x) => x.amount > 0);

  return (
    <>
      <PageHeader title={e.name} subtitle={`${e.position || "Tanpa posisi"}${e.active ? "" : " · tidak aktif"}`} back={{ href: "/team", label: "Semua karyawan" }} actions={<Link href={`/team/attendance?karyawan=${e.id}`} className="btn">Lihat absensi</Link>} />
      <StatRow>
        <Stat label={`Hadir ${periodLabel(period)}`} value={`${number(r.daysPresent)} hari`} hint={r.leaveDays ? `${r.leaveDays} hari cuti/sakit/izin` : "Tanpa cuti, sakit atau izin"} />
        <Stat label="Jam kerja" value={hoursLabel(r.workedMinutes)} hint={r.overtimeMinutes ? `Lembur ${hoursLabel(r.overtimeMinutes)}` : "Belum ada lembur"} />
        <Stat label="Terlambat" value={`${number(r.lateCount)} kali`} tone={r.lateCount ? "warn" : "default"} hint={r.lateMinutes ? `Total ${r.lateMinutes} menit` : undefined} />
        <Stat label="Sisa kasbon" value={rupiah(balance)} tone={balance > 0 ? "warn" : "default"} />
      </StatRow>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <Card icon={<UserRound />} title="Data karyawan">
          <EmployeeForm employee={e} users={users} today={today} />
        </Card>
        <div className="min-w-0 space-y-4">
          <Card icon={<KeyRound />} title="PIN kiosk" description={e.pinHash ? "PIN sudah diatur. Isi PIN baru untuk mengganti." : "Belum ada PIN: karyawan ini belum bisa absen di kiosk."}>
            <ActionForm action={setPinAction} inlineError className="space-y-3 p-4 md:p-5">
              <input type="hidden" name="id" value={e.id} />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pin1" className="label">PIN baru</label>
                  <input id="pin1" name="pin" type="password" inputMode="numeric" autoComplete="new-password" pattern="\d{4,6}" maxLength={6} className="input w-full tabular-nums" />
                </div>
                <div>
                  <label htmlFor="pin2" className="label">Ulangi PIN</label>
                  <input id="pin2" name="pin2" type="password" inputMode="numeric" autoComplete="new-password" pattern="\d{4,6}" maxLength={6} className="input w-full tabular-nums" />
                </div>
              </div>
              <p className="hint">4 sampai 6 angka, bukan angka sama semua atau berurutan. PIN disimpan teracak, tidak bisa dilihat lagi.</p>
              <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
                <SubmitButton name="op" value="set" className="btn-primary">Simpan PIN</SubmitButton>
                {e.pinHash && <SubmitButton name="op" value="remove" className="btn-ghost">Hapus PIN</SubmitButton>}
              </div>
            </ActionForm>
          </Card>

          <Card icon={<HandCoins />} title="Kasbon" description={`Sisa ${rupiah(balance)}. Dipotong lewat baris Bayar kasbon di penggajian.`}>
            {advances.length === 0 && repaid.length === 0 ? (
              <Empty title="Belum ada kasbon">Catat uang yang dipinjamkan ke karyawan di bawah. Kasbon bukan biaya: yang masuk laba rugi tetap gajinya.</Empty>
            ) : (
              <table className="table">
                <thead><tr><th>Tanggal</th><th>Keterangan</th><th className="num">Rp</th></tr></thead>
                <tbody>
                  {advances.map((a) => <tr key={a.id}><td className="text-xs whitespace-nowrap">{dateOnly(`${a.date}T12:00:00+07:00`)}</td><td className="text-xs">Kasbon{a.note ? `: ${a.note}` : ""}</td><td className="num">{number(a.amount)}</td></tr>)}
                  {repaid.map(({ run, amount }) => <tr key={run.id}><td className="text-xs whitespace-nowrap">{run.paidDate ? dateOnly(`${run.paidDate}T12:00:00+07:00`) : "-"}</td><td className="text-xs">Dipotong gaji {periodLabel(run.period)}</td><td className="num text-success">−{number(amount)}</td></tr>)}
                </tbody>
                <tfoot><tr><td colSpan={2}>Sisa</td><td className="num font-semibold">{number(balance)}</td></tr></tfoot>
              </table>
            )}
            <ActionForm action={addAdvanceAction} inlineError className="grid gap-3 border-t border-border p-4 sm:grid-cols-2 md:p-5">
              <input type="hidden" name="employeeId" value={e.id} />
              <div>
                <label htmlFor="adv-date" className="label">Tanggal</label>
                <input id="adv-date" name="date" type="date" required defaultValue={today} className="input w-full" />
              </div>
              <div>
                <label htmlFor="adv-amount" className="label">Nominal (Rp)</label>
                <input id="adv-amount" name="amount" inputMode="numeric" required className="input w-full tabular-nums" />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="adv-note" className="label">Keterangan <span className="font-normal text-muted">(opsional)</span></label>
                <input id="adv-note" name="note" maxLength={200} className="input w-full" />
              </div>
              <div className="flex justify-end sm:col-span-2">
                <SubmitButton className="btn">Catat kasbon</SubmitButton>
              </div>
            </ActionForm>
          </Card>
        </div>
      </div>
    </>
  );
}
