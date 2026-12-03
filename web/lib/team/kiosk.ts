import type { DB } from "../types";
import { punch } from "./attendance";
import { clearPinFailures, lockedUntil, PIN_RE, recordPinFailure, verifyPin } from "./pin";
import { teamOf } from "./store";
import { jktTime } from "./time";

export type KioskResult = { ok: boolean; message: string; kind?: "in" | "out"; at?: string; name?: string };

/**
 * One kiosk punch: check locks, verify the PIN, then clock in or out. Returns instead of throwing on a
 * wrong PIN so the failed attempt is saved (the caller persists the document either way).
 */
export function kioskPunch(db: DB, tenantId: string, employeeId: string, pin: string, by: string, now = Date.now()): KioskResult {
  const team = teamOf(db);
  const emp = team.employees.find((e) => e.id === employeeId && e.active);
  if (!emp) return { ok: false, message: "Karyawan tidak ditemukan. Muat ulang halaman." };
  const locked = lockedUntil(team, emp.id, now);
  if (locked) return { ok: false, message: `Terlalu banyak PIN salah. Coba lagi pukul ${jktTime(locked)}, atau minta Admin mencatat absen.` };
  if (!emp.pinHash) return { ok: false, message: `${emp.name} belum punya PIN. Minta Owner atau Admin mengaturnya di halaman Karyawan.` };
  if (!PIN_RE.test(pin) || !verifyPin(pin, emp.pinHash, tenantId, emp.id)) {
    const left = recordPinFailure(team, emp.id, now);
    const until = lockedUntil(team, emp.id, now);
    return { ok: false, message: until ? `PIN salah. Absen ${emp.name} dikunci sampai pukul ${jktTime(until)}.` : `PIN salah. Sisa ${left} kali percobaan.` };
  }
  clearPinFailures(team, emp.id);
  try {
    const r = punch(team, emp.id, { now, source: "kiosk", by: `Kiosk (${by})` });
    const at = r.kind === "in" ? r.entry.clockIn! : r.entry.clockOut!;
    return { ok: true, kind: r.kind, at, name: emp.name, message: `${emp.name} ${r.kind === "in" ? "masuk" : "pulang"} pukul ${jktTime(at)}` };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}
