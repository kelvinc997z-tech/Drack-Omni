import { audit, teamSettings } from "./store";
import { hhmmToMinutes, isDateKey, isHhmm, jktDate, jktInstant, jktMinutes, jktTime } from "./time";
import type { AttendanceEntry, AttendanceSource, Employee, EntryKind, LeaveKind, TeamSettings, TeamState } from "./types";

// Clock in/out, leave and corrections. Pure: every function works on the TeamState it is given and
// takes `now`, so the edge cases (double clock-in, overnight shift, forgotten clock-out) are testable.
//
// Rules
// - One open shift per employee. A second clock-in while a shift is open is refused, unless that shift
//   is older than maxShiftHours: then it is a forgotten clock-out (it stays open, flagged on screen and
//   counted as a day present with 0 hours until Owner/Admin corrects it) and the new clock-in is allowed.
// - A shift belongs to the Jakarta date of its clock-in, so a 22:00–06:00 shift is one day of 8 hours.
// - Clock-out closes the open shift if it is younger than maxShiftHours; an older one needs a correction.
// - A day marked cuti/sakit/izin refuses a clock-in until Owner/Admin removes the leave.

export const LEAVE_KINDS: LeaveKind[] = ["cuti", "sakit", "izin"];
export const KIND_LABEL: Record<EntryKind, string> = { work: "Kerja", cuti: "Cuti", sakit: "Sakit", izin: "Izin" };
export const SOURCE_LABEL: Record<AttendanceSource, string> = { self: "Mandiri", kiosk: "Kiosk", admin: "Admin" };

const HOUR = 3600 * 1000;

export const rid = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;

export function findEmployee(team: TeamState, id: string): Employee {
  const e = team.employees.find((x) => x.id === id);
  if (!e) throw new Error("Karyawan tidak ditemukan");
  return e;
}

export function shiftStartOf(emp: Pick<Employee, "shiftStart">, s: TeamSettings) {
  return emp.shiftStart && isHhmm(emp.shiftStart) ? emp.shiftStart : s.shiftStart;
}

const isOpen = (e: AttendanceEntry) => e.kind === "work" && !!e.clockIn && !e.clockOut;

/** Open shift older than maxShiftHours: the clock-out was forgotten. */
export function isForgotten(e: AttendanceEntry, now: number, s: TeamSettings) {
  return isOpen(e) && now - Date.parse(e.clockIn!) > s.maxShiftHours * HOUR;
}

/** The employee's current open shift (not forgotten), if any. */
export function currentShift(team: TeamState, employeeId: string, now: number): AttendanceEntry | null {
  const s = teamSettings(team);
  const open = team.attendance.filter((e) => e.employeeId === employeeId && isOpen(e) && !isForgotten(e, now, s));
  return open.sort((a, b) => b.clockIn!.localeCompare(a.clockIn!))[0] ?? null;
}

/**
 * Late minutes of a clock-in against a shift start, after the grace period. The difference is taken on
 * the 24-hour circle so a 22:00 shift started at 00:20 is 140 minutes late, and a clock-in up to 12 hours
 * before the start counts as early (0).
 */
export function lateMinutes(clockIn: string, shiftStart: string, graceMinutes: number) {
  const diff = (((jktMinutes(clockIn) - hhmmToMinutes(shiftStart)) % 1440) + 1440) % 1440;
  if (diff > 720) return 0;
  return diff > graceMinutes ? diff : 0;
}

function leaveOn(team: TeamState, employeeId: string, date: string) {
  return team.attendance.find((e) => e.employeeId === employeeId && e.date === date && e.kind !== "work");
}

type Punch = { now: number; source: AttendanceSource; by: string; note?: string };

export function clockIn(team: TeamState, employeeId: string, p: Punch): AttendanceEntry {
  const emp = findEmployee(team, employeeId);
  if (!emp.active) throw new Error(`${emp.name} tidak aktif`);
  const open = currentShift(team, employeeId, p.now);
  if (open) throw new Error(`${emp.name} sudah absen masuk pukul ${jktTime(open.clockIn!)}. Absen pulang dulu.`);
  const at = new Date(p.now).toISOString();
  const date = jktDate(at);
  const leave = leaveOn(team, employeeId, date);
  if (leave) throw new Error(`${emp.name} tercatat ${KIND_LABEL[leave.kind].toLowerCase()} hari ini. Minta Owner atau Admin menghapus catatan itu bila ${emp.name} masuk kerja.`);
  const entry: AttendanceEntry = { id: rid("att"), employeeId, date, kind: "work", clockIn: at, clockOut: null, source: p.source, note: (p.note ?? "").trim().slice(0, 200), createdAt: at, createdBy: p.by };
  team.attendance.push(entry);
  return entry;
}

export function clockOut(team: TeamState, employeeId: string, p: Punch): AttendanceEntry {
  const emp = findEmployee(team, employeeId);
  const open = currentShift(team, employeeId, p.now);
  if (!open) {
    const s = teamSettings(team);
    const stale = team.attendance.some((e) => e.employeeId === employeeId && isForgotten(e, p.now, s));
    throw new Error(stale ? `Absen masuk terakhir ${emp.name} lebih dari ${s.maxShiftHours} jam lalu. Minta Owner atau Admin mengoreksi jam pulangnya.` : `${emp.name} belum absen masuk.`);
  }
  open.clockOut = new Date(p.now).toISOString();
  return open;
}

/** Kiosk: clock out when a shift is open, otherwise clock in. */
export function punch(team: TeamState, employeeId: string, p: Punch): { kind: "in" | "out"; entry: AttendanceEntry } {
  return currentShift(team, employeeId, p.now) ? { kind: "out", entry: clockOut(team, employeeId, p) } : { kind: "in", entry: clockIn(team, employeeId, p) };
}

export type TodayStatus =
  | { state: "none" }
  | { state: "in"; entry: AttendanceEntry; late: number }
  | { state: "out"; entry: AttendanceEntry; late: number }
  | { state: "leave"; entry: AttendanceEntry }
  | { state: "forgotten"; entry: AttendanceEntry };

/** What the employee's day looks like now (an overnight shift started yesterday still shows as "in"). */
export function todayStatus(team: TeamState, emp: Employee, now: number): TodayStatus {
  const s = teamSettings(team);
  const open = currentShift(team, emp.id, now);
  const start = shiftStartOf(emp, s);
  if (open) return { state: "in", entry: open, late: lateMinutes(open.clockIn!, start, s.lateGraceMinutes) };
  const today = jktDate(now);
  const mine = team.attendance.filter((e) => e.employeeId === emp.id && e.date === today);
  const leave = mine.find((e) => e.kind !== "work");
  if (leave) return { state: "leave", entry: leave };
  const done = mine.filter((e) => e.kind === "work" && e.clockOut).sort((a, b) => b.clockOut!.localeCompare(a.clockOut!))[0];
  if (done) {
    const first = mine.filter((e) => e.kind === "work" && e.clockIn).sort((a, b) => a.clockIn!.localeCompare(b.clockIn!))[0]!;
    return { state: "out", entry: done, late: lateMinutes(first.clockIn!, start, s.lateGraceMinutes) };
  }
  const forgotten = team.attendance.filter((e) => e.employeeId === emp.id && isForgotten(e, now, s)).sort((a, b) => b.clockIn!.localeCompare(a.clockIn!))[0];
  if (forgotten && Date.parse(forgotten.clockIn!) > now - 3 * 24 * HOUR) return { state: "forgotten", entry: forgotten };
  return { state: "none" };
}

// ---- Monthly recap ---------------------------------------------------------------------------

export type DayRecap = { date: string; minutes: number; overtime: number; late: number; firstIn: string | null; open: boolean; forgotten: boolean };

export type Recap = {
  employeeId: string;
  daysPresent: number;
  workedMinutes: number;
  overtimeMinutes: number;
  lateCount: number;
  lateMinutes: number;
  leave: Record<LeaveKind, number>;
  leaveDays: number;
  /** Shifts without a clock-out older than maxShiftHours (counted as present, 0 hours). */
  forgotten: number;
  days: DayRecap[];
};

/**
 * Recap of one employee for a period (YYYY-MM): days present (distinct dates with a clock-in), hours
 * (closed shifts only), late arrivals (first clock-in of the day vs. the shift start + grace) and overtime
 * (per day, minutes worked beyond shiftHours).
 */
export function recapFor(team: TeamState, emp: Employee, period: string, now: number): Recap {
  const s = teamSettings(team);
  const start = shiftStartOf(emp, s);
  const entries = team.attendance.filter((e) => e.employeeId === emp.id && e.date.startsWith(`${period}-`));
  const leave: Record<LeaveKind, number> = { cuti: 0, sakit: 0, izin: 0 };
  const leaveDates = new Map<string, LeaveKind>();
  for (const e of entries) if (e.kind !== "work") leaveDates.set(e.date, e.kind);
  for (const k of leaveDates.values()) leave[k]++;
  const byDate = new Map<string, AttendanceEntry[]>();
  for (const e of entries) if (e.kind === "work" && e.clockIn) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  const days: DayRecap[] = [];
  for (const [date, list] of [...byDate].sort(([a], [b]) => a.localeCompare(b))) {
    let minutes = 0;
    let open = false;
    let forgotten = false;
    for (const e of list) {
      if (e.clockOut) minutes += Math.max(0, Math.round((Date.parse(e.clockOut) - Date.parse(e.clockIn!)) / 60000));
      else if (isForgotten(e, now, s)) forgotten = true;
      else open = true;
    }
    const firstIn = list.map((e) => e.clockIn!).sort()[0] ?? null;
    days.push({ date, minutes, overtime: Math.max(0, minutes - s.shiftHours * 60), late: firstIn ? lateMinutes(firstIn, start, s.lateGraceMinutes) : 0, firstIn, open, forgotten });
  }
  return {
    employeeId: emp.id,
    daysPresent: days.length,
    workedMinutes: days.reduce((a, d) => a + d.minutes, 0),
    overtimeMinutes: days.reduce((a, d) => a + d.overtime, 0),
    lateCount: days.filter((d) => d.late > 0).length,
    lateMinutes: days.reduce((a, d) => a + d.late, 0),
    leave,
    leaveDays: leave.cuti + leave.sakit + leave.izin,
    forgotten: days.filter((d) => d.forgotten).length,
    days,
  };
}

// ---- Owner/Admin: add, correct, delete (audited) ---------------------------------------------

export type EntryInput = { employeeId: string; date: string; kind: EntryKind; timeIn?: string; timeOut?: string; note?: string };

/** Clock-in/out instants from a date and "HH:MM" times; a clock-out earlier than the clock-in is the next day. */
export function timesFor(date: string, timeIn?: string, timeOut?: string, maxShiftHours = 16) {
  if (!timeIn) throw new Error("Isi jam masuk");
  const clockIn = jktInstant(date, timeIn);
  if (!timeOut) return { clockIn, clockOut: null };
  const overnight = hhmmToMinutes(timeOut) <= hhmmToMinutes(timeIn);
  const clockOut = jktInstant(date, timeOut, overnight ? 1 : 0);
  if (Date.parse(clockOut) - Date.parse(clockIn) > Math.max(maxShiftHours, 16) * HOUR) throw new Error("Durasi kerja terlalu panjang. Periksa jam masuk dan pulang.");
  return { clockIn, clockOut };
}

function validateKind(kind: string): EntryKind {
  if (kind !== "work" && !(LEAVE_KINDS as string[]).includes(kind)) throw new Error("Jenis absen tidak valid");
  return kind as EntryKind;
}

export function addEntry(team: TeamState, input: EntryInput, by: string, now = Date.now()): AttendanceEntry {
  const emp = findEmployee(team, input.employeeId);
  if (!isDateKey(input.date)) throw new Error("Tanggal tidak valid");
  if (input.date > jktDate(now + 31 * 24 * HOUR)) throw new Error("Tanggal terlalu jauh ke depan");
  const kind = validateKind(input.kind);
  const sameDay = team.attendance.filter((e) => e.employeeId === emp.id && e.date === input.date);
  const s = teamSettings(team);
  let times: { clockIn: string | null; clockOut: string | null } = { clockIn: null, clockOut: null };
  if (kind === "work") {
    if (sameDay.some((e) => e.kind !== "work")) throw new Error(`${emp.name} tercatat cuti, sakit atau izin di tanggal ini. Hapus catatan itu dulu.`);
    times = timesFor(input.date, input.timeIn, input.timeOut, s.maxShiftHours);
    if (Date.parse(times.clockIn!) > now) throw new Error("Jam masuk belum terjadi");
    if (!times.clockOut && currentShift(team, emp.id, now)) throw new Error(`${emp.name} masih punya shift terbuka. Isi jam pulang.`);
    const a0 = Date.parse(times.clockIn!), a1 = times.clockOut ? Date.parse(times.clockOut) : now;
    const overlap = team.attendance.some((e) => e.employeeId === emp.id && e.kind === "work" && e.clockIn && Date.parse(e.clockIn) < a1 && (e.clockOut ? Date.parse(e.clockOut) : Date.parse(e.clockIn) + 1) > a0);
    if (overlap) throw new Error("Jam ini bertabrakan dengan absen lain karyawan ini. Koreksi absen yang ada.");
  } else if (sameDay.length) {
    throw new Error(sameDay.some((e) => e.kind === "work") ? `${emp.name} sudah absen kerja di tanggal ini.` : `Tanggal ini sudah tercatat ${KIND_LABEL[sameDay[0].kind].toLowerCase()}.`);
  }
  const entry: AttendanceEntry = { id: rid("att"), employeeId: emp.id, date: input.date, kind, ...times, source: "admin", note: (input.note ?? "").trim().slice(0, 200), createdAt: new Date(now).toISOString(), createdBy: by };
  team.attendance.push(entry);
  audit(team, { by, action: kind === "work" ? "Tambah absen" : `Tandai ${KIND_LABEL[kind].toLowerCase()}`, employeeId: emp.id, detail: `${emp.name}, ${input.date}${kind === "work" ? ` ${jktTime(entry.clockIn!)}–${entry.clockOut ? jktTime(entry.clockOut) : "belum pulang"}` : ""}${entry.note ? `: ${entry.note}` : ""}` });
  return entry;
}

const snapshot = (e: AttendanceEntry) => ({ kind: e.kind, clockIn: e.clockIn, clockOut: e.clockOut });
const describe = (x: { kind: EntryKind; clockIn: string | null; clockOut: string | null }) => (x.kind === "work" ? `${x.clockIn ? jktTime(x.clockIn) : "?"}–${x.clockOut ? jktTime(x.clockOut) : "belum pulang"}` : KIND_LABEL[x.kind]);

/** Correct a shift's times (or turn it into leave). A reason is required; before/after go to the entry and the audit log. */
export function correctEntry(team: TeamState, entryId: string, input: { kind?: EntryKind; timeIn?: string; timeOut?: string; reason: string }, by: string, now = Date.now()) {
  const entry = team.attendance.find((e) => e.id === entryId);
  if (!entry) throw new Error("Data absen tidak ditemukan");
  const reason = input.reason.trim();
  if (reason.length < 3) throw new Error("Tulis alasan koreksi (min. 3 karakter)");
  const emp = findEmployee(team, entry.employeeId);
  const kind = validateKind(input.kind ?? entry.kind);
  const before = snapshot(entry);
  if (kind === "work") {
    const t = timesFor(entry.date, input.timeIn, input.timeOut, teamSettings(team).maxShiftHours);
    if (Date.parse(t.clockIn!) > now || (t.clockOut && Date.parse(t.clockOut) > now + 60000)) throw new Error("Jam belum terjadi");
    const overlap = team.attendance.some((e) => e.id !== entry.id && e.employeeId === emp.id && e.kind === "work" && e.clockIn && Date.parse(e.clockIn) < (t.clockOut ? Date.parse(t.clockOut) : now) && (e.clockOut ? Date.parse(e.clockOut) : now) > Date.parse(t.clockIn!));
    if (overlap) throw new Error("Jam ini bertabrakan dengan absen lain karyawan ini");
    Object.assign(entry, { kind, clockIn: t.clockIn, clockOut: t.clockOut });
  } else {
    if (team.attendance.some((e) => e.id !== entry.id && e.employeeId === emp.id && e.date === entry.date)) throw new Error("Masih ada absen lain di tanggal ini. Hapus dulu.");
    Object.assign(entry, { kind, clockIn: null, clockOut: null });
  }
  const after = snapshot(entry);
  (entry.edits ??= []).push({ at: new Date(now).toISOString(), by, reason: reason.slice(0, 200), before, after });
  audit(team, { by, action: "Koreksi absen", employeeId: emp.id, detail: `${emp.name}, ${entry.date}: ${describe(before)} → ${describe(after)}. Alasan: ${reason.slice(0, 200)}` });
  return entry;
}

export function deleteEntry(team: TeamState, entryId: string, reason: string, by: string) {
  const i = team.attendance.findIndex((e) => e.id === entryId);
  if (i < 0) throw new Error("Data absen tidak ditemukan");
  if (reason.trim().length < 3) throw new Error("Tulis alasan penghapusan (min. 3 karakter)");
  const [entry] = team.attendance.splice(i, 1);
  const emp = team.employees.find((e) => e.id === entry.employeeId);
  audit(team, { by, action: "Hapus absen", employeeId: entry.employeeId, detail: `${emp?.name ?? entry.employeeId}, ${entry.date}: ${describe(entry)}. Alasan: ${reason.trim().slice(0, 200)}` });
}
