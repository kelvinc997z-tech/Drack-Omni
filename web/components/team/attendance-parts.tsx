import { LogIn, LogOut } from "lucide-react";
import { correctEntryAction, deleteEntryAction, selfClockAction } from "@/app/team-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { dateOnly } from "@/lib/format";
import { isForgotten, KIND_LABEL, lateMinutes, LEAVE_KINDS, shiftStartOf, SOURCE_LABEL, type TodayStatus } from "@/lib/team/attendance";
import { teamSettings } from "@/lib/team/store";
import { hoursLabel, jktDate, jktTime } from "@/lib/team/time";
import type { AttendanceEntry, Employee, TeamState } from "@/lib/team/types";
import { TodayTag } from "./ui";

/** The signed-in employee's own clock button. */
export function SelfClock({ employee, status }: { employee: Employee; status: TodayStatus }) {
  const working = status.state === "in";
  return (
    <ActionForm action={selfClockAction} inlineError className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 md:p-5">
      <input type="hidden" name="op" value={working ? "out" : "in"} />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-muted">{employee.name}, hari ini</p>
        <p className="mt-1"><TodayTag status={status} /></p>
      </div>
      {status.state !== "leave" && (
        <SubmitButton className={`${working ? "btn" : "btn-primary"} min-h-12 px-6 text-base max-sm:w-full`} icon={working ? <LogOut aria-hidden className="size-5" /> : <LogIn aria-hidden className="size-5" />}>
          {working ? "Absen pulang" : "Absen masuk"}
        </SubmitButton>
      )}
    </ActionForm>
  );
}

const day = (date: string) => dateOnly(`${date}T12:00:00+07:00`);

/**
 * Entries of one employee, newest first. With `manage`, every row has a correction form (reason
 * required, kept in the entry's history and the audit log) and a delete form.
 */
export function EntryList({ team, employee, entries, manage, now }: { team: TeamState; employee: Employee; entries: AttendanceEntry[]; manage: boolean; now: number }) {
  const s = teamSettings(team);
  const start = shiftStartOf(employee, s);
  return (
    <ol className="divide-y divide-border">
      {entries.map((e) => {
        const minutes = e.clockIn && e.clockOut ? Math.round((Date.parse(e.clockOut) - Date.parse(e.clockIn)) / 60000) : null;
        const late = e.kind === "work" && e.clockIn ? lateMinutes(e.clockIn, start, s.lateGraceMinutes) : 0;
        const forgotten = isForgotten(e, now, s);
        const overnight = e.clockOut && jktDate(e.clockOut) !== e.date;
        return (
          <li key={e.id} className="px-4 py-3 md:px-5">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
              <span className="w-28 shrink-0 font-medium tabular-nums">{day(e.date)}</span>
              {e.kind === "work" ? (
                <span className="tabular-nums">
                  {e.clockIn ? jktTime(e.clockIn) : "?"} sampai {e.clockOut ? `${jktTime(e.clockOut)}${overnight ? " (besoknya)" : ""}` : forgotten ? <b className="text-danger">lupa absen pulang</b> : <b className="text-success">masih bekerja</b>}
                  {minutes !== null && <span className="text-muted"> · {hoursLabel(minutes)}</span>}
                </span>
              ) : (
                <span className="tag bg-info-soft text-info">{KIND_LABEL[e.kind]}</span>
              )}
              {late > 0 && <span className="text-xs font-semibold text-warning">Telat {late} mnt</span>}
              <span className="text-xs text-muted">{SOURCE_LABEL[e.source]}{e.edits?.length ? ` · dikoreksi ${e.edits.length}×` : ""}</span>
              {e.note && <span className="basis-full text-xs text-muted">{e.note}</span>}
            </div>
            {manage && (
              <details className="group mt-1">
                <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-primary md:min-h-8">Koreksi atau hapus</summary>
                <div className="mt-2 grid gap-4 rounded-md soft-inset p-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                  <ActionForm action={correctEntryAction} inlineError className="grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="id" value={e.id} />
                    <div>
                      <label htmlFor={`k-${e.id}`} className="label">Jenis</label>
                      <select id={`k-${e.id}`} name="kind" defaultValue={e.kind} className="input w-full">
                        <option value="work">Kerja</option>
                        {LEAVE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor={`i-${e.id}`} className="label">Masuk</label>
                        <input id={`i-${e.id}`} name="timeIn" type="time" defaultValue={e.clockIn ? jktTime(e.clockIn) : ""} className="input w-full" />
                      </div>
                      <div>
                        <label htmlFor={`o-${e.id}`} className="label">Pulang</label>
                        <input id={`o-${e.id}`} name="timeOut" type="time" defaultValue={e.clockOut ? jktTime(e.clockOut) : ""} className="input w-full" />
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor={`r-${e.id}`} className="label">Alasan koreksi</label>
                      <input id={`r-${e.id}`} name="reason" required minLength={3} maxLength={200} className="input w-full" placeholder="Mis. lupa absen pulang, sesuai catatan mandor" />
                      <p className="hint">Jam pulang lebih awal dari jam masuk dibaca sebagai hari berikutnya (shift malam).</p>
                    </div>
                    <div className="sm:col-span-2"><SubmitButton className="btn">Simpan koreksi</SubmitButton></div>
                  </ActionForm>
                  <ActionForm action={deleteEntryAction} inlineError confirm="Hapus absen ini? Penghapusan tercatat di riwayat." className="space-y-3 border-t border-border pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4">
                    <input type="hidden" name="id" value={e.id} />
                    <div>
                      <label htmlFor={`d-${e.id}`} className="label">Alasan hapus</label>
                      <input id={`d-${e.id}`} name="reason" required minLength={3} maxLength={200} className="input w-full" />
                    </div>
                    <SubmitButton className="btn-danger">Hapus absen</SubmitButton>
                  </ActionForm>
                </div>
              </details>
            )}
          </li>
        );
      })}
    </ol>
  );
}
