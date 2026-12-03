import { CalendarCheck, ChevronLeft, ChevronRight, ClipboardPen, History, ListOrdered, MonitorSmartphone, UserRound } from "lucide-react";
import Link from "next/link";
import { addEntryAction } from "@/app/team-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { EntryList, SelfClock } from "@/components/team/attendance-parts";
import { TodayTag } from "@/components/team/ui";
import { Card, Empty, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { dateTime, number } from "@/lib/format";
import { employeeForUser } from "@/lib/team/employees";
import { KIND_LABEL, LEAVE_KINDS, recapFor, shiftStartOf, todayStatus } from "@/lib/team/attendance";
import { readTeam, teamSettings } from "@/lib/team/store";
import { hoursLabel, isPeriod, jktDate, periodLabel, prevPeriod } from "@/lib/team/time";

export const metadata = { title: "Absensi | Drack Omni" };

const nextPeriod = (p: string) => {
  const [y, m] = p.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
};

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ bulan?: string; karyawan?: string }> }) {
  const sp = await searchParams;
  const { role, session } = await requireAccess("team.attendance");
  const db = await getDB();
  const team = readTeam(db);
  const s = teamSettings(team);
  const manage = can(role, "team.manage");
  const now = new Date().getTime();
  const today = jktDate(now);
  const thisPeriod = today.slice(0, 7);
  const period = sp.bulan && isPeriod(sp.bulan) && sp.bulan <= thisPeriod ? sp.bulan : thisPeriod;
  const me = employeeForUser(db, session.userId);
  const href = (q: { bulan?: string; karyawan?: string }) => {
    const u = new URLSearchParams();
    if (q.bulan && q.bulan !== thisPeriod) u.set("bulan", q.bulan);
    if (q.karyawan) u.set("karyawan", q.karyawan);
    const qs = u.toString();
    return `/team/attendance${qs ? `?${qs}` : ""}`;
  };
  // Staff see only their own record; Owner/Admin pick anyone.
  const selected = manage ? team.employees.find((e) => e.id === sp.karyawan) ?? null : me;
  const entriesOf = (id: string) => team.attendance.filter((a) => a.employeeId === id && a.date.startsWith(`${period}-`)).sort((a, b) => b.date.localeCompare(a.date) || (b.clockIn ?? "").localeCompare(a.clockIn ?? ""));
  const active = team.employees.filter((e) => e.active).sort((a, b) => a.name.localeCompare(b.name));
  const recapRows = manage ? team.employees.filter((e) => e.active || team.attendance.some((a) => a.employeeId === e.id && a.date.startsWith(`${period}-`))).map((e) => ({ e, r: recapFor(team, e, period, now) })) : [];
  const audit = manage ? [...(team.audit ?? [])].reverse().filter((a) => /absen|Tandai/i.test(a.action)).slice(0, 12) : [];

  const monthNav = (
    <nav aria-label="Pilih bulan" className="flex items-center gap-1">
      <Link href={href({ bulan: prevPeriod(period), karyawan: sp.karyawan })} className="btn btn-sm btn-icon" aria-label={`Bulan sebelumnya, ${periodLabel(prevPeriod(period))}`}><ChevronLeft aria-hidden className="size-4" /></Link>
      <span className="min-w-32 text-center text-sm font-semibold">{periodLabel(period)}</span>
      {period < thisPeriod ? (
        <Link href={href({ bulan: nextPeriod(period), karyawan: sp.karyawan })} className="btn btn-sm btn-icon" aria-label={`Bulan berikutnya, ${periodLabel(nextPeriod(period))}`}><ChevronRight aria-hidden className="size-4" /></Link>
      ) : (
        <span aria-hidden className="btn btn-sm btn-icon pointer-events-none opacity-40"><ChevronRight className="size-4" /></span>
      )}
    </nav>
  );

  return (
    <>
      <PageHeader
        title="Absensi"
        subtitle={manage ? `Shift mulai ${s.shiftStart}, toleransi telat ${s.lateGraceMinutes} menit, lembur setelah ${s.shiftHours} jam kerja per hari.` : "Absen masuk dan pulang, dan rekap absensi Anda sendiri."}
        actions={
          <Link href="/kiosk" className="btn">
            <MonitorSmartphone aria-hidden className="size-4" />
            Kiosk absensi
          </Link>
        }
      />

      <div className={manage ? "grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]" : "max-w-4xl"}>
        <div className="min-w-0 space-y-4">
          {manage ? (
            <Card icon={<CalendarCheck />} title="Hari ini" description={`${number(active.filter((e) => ["in", "out"].includes(todayStatus(team, e, now).state)).length)} dari ${number(active.length)} karyawan sudah absen`}>
              {active.length === 0 ? (
                <Empty title="Belum ada karyawan" action={<Link href="/team" className="btn">Tambah karyawan</Link>}>Absensi dimulai setelah karyawan ditambahkan.</Empty>
              ) : (
                <ul className="divide-y divide-border">
                  {active.map((e) => (
                    <li key={e.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2.5 md:px-5">
                      <Link href={href({ bulan: period, karyawan: e.id })} className="min-w-0 text-sm font-medium text-primary hover:underline">
                        {e.name} <span className="font-normal text-muted">· {e.position || "Tanpa posisi"}{shiftStartOf(e, s) !== s.shiftStart ? `, shift ${shiftStartOf(e, s)}` : ""}</span>
                      </Link>
                      <TodayTag status={todayStatus(team, e, now)} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ) : (
            <Card icon={<UserRound />} title="Absen saya">
              {me ? <SelfClock employee={me} status={todayStatus(team, me, now)} /> : <Empty title="Akun belum ditautkan">Akun Anda belum ditautkan ke data karyawan. Minta Owner atau Admin menautkannya di halaman Karyawan, atau absen lewat kiosk dengan PIN.</Empty>}
            </Card>
          )}
          {manage && me && (
            <Card icon={<UserRound />} title="Absen saya">
              <SelfClock employee={me} status={todayStatus(team, me, now)} />
            </Card>
          )}

          {manage && (
            <Card icon={<ListOrdered />} title={`Rekap ${periodLabel(period)}`} description="Pilih nama untuk melihat dan mengoreksi absennya." actions={monthNav}>
              {recapRows.length === 0 ? (
                <Empty title="Belum ada data">Belum ada karyawan atau absen di bulan ini.</Empty>
              ) : (
                <div className="overflow-x-auto">
                  <table className="table table-hover">
                    <thead>
                      <tr><th>Karyawan</th><th className="num">Hadir (hari)</th><th className="num">Jam kerja</th><th className="num">Lembur</th><th className="num">Telat</th><th className="num">Cuti / sakit / izin</th><th className="num">Lupa pulang</th></tr>
                    </thead>
                    <tbody>
                      {recapRows.map(({ e, r }) => (
                        <tr key={e.id} aria-current={selected?.id === e.id ? "true" : undefined} className={selected?.id === e.id ? "bg-surface-2" : undefined}>
                          <td className="min-w-40"><Link href={href({ bulan: period, karyawan: e.id })} className="font-medium text-primary hover:underline">{e.name}</Link></td>
                          <td className="num">{number(r.daysPresent)}</td>
                          <td className="num whitespace-nowrap">{hoursLabel(r.workedMinutes)}</td>
                          <td className="num whitespace-nowrap">{r.overtimeMinutes ? hoursLabel(r.overtimeMinutes) : "-"}</td>
                          <td className={`num whitespace-nowrap ${r.lateCount ? "text-warning" : ""}`}>{r.lateCount ? `${r.lateCount}× (${r.lateMinutes} mnt)` : "-"}</td>
                          <td className="num">{r.leave.cuti} / {r.leave.sakit} / {r.leave.izin}</td>
                          <td className={`num ${r.forgotten ? "font-semibold text-danger" : ""}`}>{r.forgotten || "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {selected && (
            <Card
              icon={<CalendarCheck />}
              title={manage ? `${selected.name}, ${periodLabel(period)}` : `Absen saya, ${periodLabel(period)}`}
              description={(() => {
                const r = recapFor(team, selected, period, now);
                return `${r.daysPresent} hari hadir · ${hoursLabel(r.workedMinutes)} · telat ${r.lateCount}× · lembur ${hoursLabel(r.overtimeMinutes)}`;
              })()}
              actions={manage ? <Link href={href({ bulan: period })} className="btn btn-sm btn-ghost">Tutup</Link> : monthNav}
            >
              {entriesOf(selected.id).length === 0 ? (
                <Empty title="Belum ada absen di bulan ini">{manage ? "Catat absen atau cuti lewat formulir di samping." : "Absen masuk lewat tombol di atas atau di kiosk."}</Empty>
              ) : (
                <EntryList team={team} employee={selected} entries={entriesOf(selected.id)} manage={manage} now={now} />
              )}
            </Card>
          )}
        </div>

        {manage && (
          <div className="min-w-0 space-y-4">
            <Card icon={<ClipboardPen />} title="Catat absen, cuti, sakit atau izin" description="Untuk yang lupa absen atau tidak masuk. Tercatat atas nama Anda.">
              {active.length === 0 ? (
                <Empty title="Belum ada karyawan" />
              ) : (
                <ActionForm action={addEntryAction} inlineError className="grid gap-3 p-4 sm:grid-cols-2 md:p-5">
                  <div className="sm:col-span-2">
                    <label htmlFor="ae-emp" className="label">Karyawan</label>
                    <select id="ae-emp" name="employeeId" defaultValue={selected?.id ?? active[0].id} className="input w-full">
                      {active.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ae-date" className="label">Tanggal</label>
                    <input id="ae-date" name="date" type="date" required defaultValue={today} max={today} className="input w-full" />
                  </div>
                  <div>
                    <label htmlFor="ae-kind" className="label">Jenis</label>
                    <select id="ae-kind" name="kind" defaultValue="work" className="input w-full">
                      <option value="work">Kerja (isi jam)</option>
                      {LEAVE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ae-in" className="label">Jam masuk</label>
                    <input id="ae-in" name="timeIn" type="time" className="input w-full" />
                  </div>
                  <div>
                    <label htmlFor="ae-out" className="label">Jam pulang</label>
                    <input id="ae-out" name="timeOut" type="time" className="input w-full" />
                  </div>
                  <p className="hint sm:col-span-2">Jam diisi hanya untuk jenis Kerja. Jam pulang lebih awal dari jam masuk = shift malam, pulang besoknya.</p>
                  <div className="sm:col-span-2">
                    <label htmlFor="ae-note" className="label">Catatan <span className="font-normal text-muted">(opsional)</span></label>
                    <input id="ae-note" name="note" maxLength={200} className="input w-full" placeholder="Mis. surat dokter" />
                  </div>
                  <div className="flex justify-end border-t border-border pt-4 sm:col-span-2"><SubmitButton>Simpan</SubmitButton></div>
                </ActionForm>
              )}
            </Card>

            <Card icon={<History />} title="Riwayat koreksi" description="Setiap tambah, koreksi dan hapus oleh Owner atau Admin">
              {audit.length === 0 ? (
                <Empty title="Belum ada koreksi">Koreksi jam dan catatan cuti tampil di sini dengan nama dan alasannya.</Empty>
              ) : (
                <ol className="divide-y divide-border">
                  {audit.map((a, i) => (
                    <li key={i} className="px-4 py-2.5 text-sm md:px-5">
                      <p><b>{a.action}</b> <span className="text-muted">oleh {a.by}, {dateTime(a.at)}</span></p>
                      <p className="text-xs text-neutral-strong">{a.detail}</p>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
