import { Clock3, Contact, MonitorSmartphone, UserPlus } from "lucide-react";
import Link from "next/link";
import { saveTeamSettingsAction } from "@/app/team-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { EmployeeForm, TodayTag } from "@/components/team/ui";
import { Card, Empty, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { ROLE_LABEL } from "@/lib/auth/roles";
import { builtInUsers, listUsers } from "@/lib/auth/user-admin";
import { demoLoginEnabled } from "@/lib/auth/users";
import { getDB } from "@/lib/data";
import { number } from "@/lib/format";
import { todayStatus } from "@/lib/team/attendance";
import { PAY_TYPE_LABEL, RATE_UNIT } from "@/lib/team/payroll";
import { readTeam, teamSettings } from "@/lib/team/store";
import { jktDate } from "@/lib/team/time";
import { withTenant } from "@/lib/tenant";

export const metadata = { title: "Karyawan | Drack Omni" };

export default async function EmployeesPage() {
  const { tenantId } = await requireAccess("team.manage");
  const db = await getDB();
  const team = readTeam(db);
  const s = teamSettings(team);
  const users = withTenant(tenantId, () => [...builtInUsers(demoLoginEnabled()), ...listUsers()]);
  const now = new Date().getTime();
  const emps = [...team.employees].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  const active = emps.filter((e) => e.active);
  const noPin = active.filter((e) => !e.pinHash).length;

  return (
    <>
      <PageHeader
        title="Karyawan"
        subtitle="Data tim gudang, tarif gaji dan PIN kiosk. Hanya Owner dan Admin yang melihat halaman ini."
        actions={
          <Link href="/kiosk" className="btn">
            <MonitorSmartphone aria-hidden className="size-4" />
            Buka kiosk absensi
          </Link>
        }
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className="min-w-0 space-y-4">
          <Card icon={<Contact />} title="Daftar karyawan" description={`${number(active.length)} aktif${noPin ? `, ${number(noPin)} belum punya PIN kiosk` : ""}`}>
            {emps.length === 0 ? (
              <Empty title="Belum ada karyawan">Tambahkan karyawan lewat formulir di samping. Staf gudang tidak perlu punya akun login: mereka absen di kiosk dengan PIN.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="table table-hover">
                  <thead>
                    <tr><th>Nama</th><th>Hari ini</th><th>Jenis gaji</th><th className="num">Tarif (Rp)</th><th className="num">Lembur / jam (Rp)</th><th>Kiosk</th><th>Akun login</th></tr>
                  </thead>
                  <tbody>
                    {emps.map((e) => {
                      const user = users.find((u) => u.id === e.userId);
                      return (
                        <tr key={e.id} className={e.active ? undefined : "text-muted"}>
                          <td className="min-w-44">
                            <Link href={`/team/${e.id}`} className="font-medium text-primary hover:underline">{e.name}</Link>
                            <div className="text-xs text-muted">{e.position || "Tanpa posisi"}{e.active ? "" : " · tidak aktif"}{e.shiftStart ? ` · mulai ${e.shiftStart}` : ""}</div>
                          </td>
                          <td>{e.active ? <TodayTag status={todayStatus(team, e, now)} /> : <span className="text-xs">-</span>}</td>
                          <td className="whitespace-nowrap">{PAY_TYPE_LABEL[e.payType]}</td>
                          <td className="num whitespace-nowrap">{number(e.rate)} <span className="text-xs text-muted">{RATE_UNIT[e.payType]}</span></td>
                          <td className="num">{number(e.overtimeRate)}</td>
                          <td className="text-xs whitespace-nowrap">{e.pinHash ? "PIN diatur" : <span className="font-semibold text-warning">Belum ada PIN</span>}</td>
                          <td className="text-xs">{user ? `${user.name || user.email} (${ROLE_LABEL[user.role]})` : "-"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card icon={<Clock3 />} title="Aturan jam kerja" description="Dipakai untuk menghitung terlambat dan lembur di rekap dan penggajian.">
            <ActionForm action={saveTeamSettingsAction} inlineError className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4 md:p-5">
              <div>
                <label htmlFor="ts-start" className="label">Mulai shift</label>
                <input id="ts-start" name="shiftStart" type="time" required defaultValue={s.shiftStart} className="input w-full" />
              </div>
              <div>
                <label htmlFor="ts-hours" className="label">Jam kerja normal / hari</label>
                <input id="ts-hours" name="shiftHours" type="number" inputMode="numeric" min={1} max={16} required defaultValue={s.shiftHours} className="input w-full tabular-nums" />
              </div>
              <div>
                <label htmlFor="ts-grace" className="label">Toleransi telat (menit)</label>
                <input id="ts-grace" name="lateGraceMinutes" type="number" inputMode="numeric" min={0} max={120} required defaultValue={s.lateGraceMinutes} className="input w-full tabular-nums" />
              </div>
              <div>
                <label htmlFor="ts-max" className="label">Lupa absen pulang setelah (jam)</label>
                <input id="ts-max" name="maxShiftHours" type="number" inputMode="numeric" min={1} max={24} required defaultValue={s.maxShiftHours} className="input w-full tabular-nums" />
              </div>
              <p className="hint sm:col-span-2 lg:col-span-4">Jam kerja di atas jam normal dihitung lembur per hari. Shift yang belum absen pulang setelah batas di atas ditandai lupa absen pulang (0 jam) sampai dikoreksi.</p>
              <div className="flex justify-end border-t border-border pt-4 sm:col-span-2 lg:col-span-4">
                <SubmitButton className="btn">Simpan aturan</SubmitButton>
              </div>
            </ActionForm>
          </Card>
        </div>

        <Card icon={<UserPlus />} title="Tambah karyawan">
          <EmployeeForm users={users} today={jktDate(now)} />
        </Card>
      </div>
    </>
  );
}
