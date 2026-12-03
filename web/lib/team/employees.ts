import type { DB } from "../types";
import { findEmployee, rid } from "./attendance";
import { assertPinStrength, clearPinFailures, hashPin } from "./pin";
import { audit, teamOf, teamSettings } from "./store";
import { isDateKey, isHhmm } from "./time";
import type { Employee, PayType, TeamSettings } from "./types";

export type EmployeeInput = {
  name: string;
  position: string;
  phone: string;
  userId?: string | null;
  payType: string;
  rate: number;
  overtimeRate: number;
  bankName?: string;
  bankAccount?: string;
  startDate: string;
  shiftStart?: string;
  active?: boolean;
};

const PAY_TYPES: PayType[] = ["monthly", "daily", "hourly"];

function clean(db: DB, input: EmployeeInput, selfId?: string): Omit<Employee, "id" | "createdAt" | "pinHash"> {
  const team = teamOf(db);
  const name = input.name.trim();
  if (name.length < 2) throw new Error("Nama karyawan wajib diisi");
  if (name.length > 80) throw new Error("Nama maksimal 80 karakter");
  if (team.employees.some((e) => e.id !== selfId && e.name.toLowerCase() === name.toLowerCase())) throw new Error(`Karyawan "${name}" sudah ada. Bedakan namanya (mis. tambah inisial) agar tidak tertukar di kiosk.`);
  if (!(PAY_TYPES as string[]).includes(input.payType)) throw new Error("Jenis gaji tidak valid");
  for (const [v, label] of [[input.rate, "Tarif gaji"], [input.overtimeRate, "Tarif lembur"]] as const) {
    if (!Number.isSafeInteger(v) || v < 0) throw new Error(`${label} tidak valid`);
    if (v > 1_000_000_000) throw new Error(`${label} terlalu besar`);
  }
  if (!isDateKey(input.startDate)) throw new Error("Tanggal mulai kerja tidak valid");
  const phone = input.phone.trim();
  if (phone && !/^\+?[\d\s-]{8,20}$/.test(phone)) throw new Error("Nomor HP tidak valid");
  const bankAccount = (input.bankAccount ?? "").replace(/[\s.-]/g, "");
  if (bankAccount && !/^\d{5,20}$/.test(bankAccount)) throw new Error("Nomor rekening hanya angka, 5 sampai 20 digit");
  const shiftStart = (input.shiftStart ?? "").trim();
  if (shiftStart && !isHhmm(shiftStart)) throw new Error("Jam mulai shift tidak valid (JJ:MM)");
  const userId = input.userId?.trim() || null;
  if (userId && team.employees.some((e) => e.id !== selfId && e.userId === userId)) throw new Error("Akun ini sudah ditautkan ke karyawan lain");
  return {
    name,
    position: input.position.trim().slice(0, 60),
    phone,
    userId,
    payType: input.payType as PayType,
    rate: input.rate,
    overtimeRate: input.overtimeRate,
    bankName: (input.bankName ?? "").trim().slice(0, 60),
    bankAccount,
    startDate: input.startDate,
    active: input.active ?? true,
    ...(shiftStart ? { shiftStart } : {}),
  };
}

export function createEmployee(db: DB, input: EmployeeInput, by: string, now = Date.now()) {
  const team = teamOf(db);
  const e: Employee = { id: rid("emp"), ...clean(db, input), createdAt: new Date(now).toISOString() };
  team.employees.push(e);
  audit(team, { by, action: "Tambah karyawan", employeeId: e.id, detail: e.name });
  return e;
}

export function updateEmployee(db: DB, id: string, input: EmployeeInput, by: string) {
  const team = teamOf(db);
  const e = findEmployee(team, id);
  const before = { rate: e.rate, overtimeRate: e.overtimeRate, payType: e.payType, active: e.active };
  const next = clean(db, { ...input, active: input.active ?? e.active }, id);
  if (!next.shiftStart) delete e.shiftStart;
  Object.assign(e, next);
  const changes = [
    before.payType !== e.payType || before.rate !== e.rate ? "tarif gaji" : "",
    before.overtimeRate !== e.overtimeRate ? "tarif lembur" : "",
    before.active !== e.active ? (e.active ? "diaktifkan" : "dinonaktifkan") : "",
  ].filter(Boolean);
  audit(team, { by, action: "Ubah karyawan", employeeId: e.id, detail: `${e.name}${changes.length ? `: ${changes.join(", ")}` : ""}` });
  return e;
}

export function setEmployeePin(db: DB, tenantId: string, id: string, pin: string | null, by: string) {
  const team = teamOf(db);
  const e = findEmployee(team, id);
  if (pin === null) {
    delete e.pinHash;
    audit(team, { by, action: "Hapus PIN", employeeId: e.id, detail: e.name });
    return e;
  }
  assertPinStrength(pin);
  e.pinHash = hashPin(pin, tenantId, e.id);
  clearPinFailures(team, e.id);
  audit(team, { by, action: "Atur PIN kiosk", employeeId: e.id, detail: e.name });
  return e;
}

export function saveTeamSettings(db: DB, input: Partial<TeamSettings>, by: string) {
  const team = teamOf(db);
  const s = { ...teamSettings(team), ...input };
  if (!isHhmm(s.shiftStart)) throw new Error("Jam mulai shift tidak valid (JJ:MM)");
  if (!Number.isInteger(s.shiftHours) || s.shiftHours < 1 || s.shiftHours > 16) throw new Error("Jam kerja normal 1 sampai 16 jam");
  if (!Number.isInteger(s.lateGraceMinutes) || s.lateGraceMinutes < 0 || s.lateGraceMinutes > 120) throw new Error("Toleransi terlambat 0 sampai 120 menit");
  if (!Number.isInteger(s.maxShiftHours) || s.maxShiftHours < s.shiftHours || s.maxShiftHours > 24) throw new Error("Batas lupa absen pulang harus antara jam kerja normal dan 24 jam");
  team.settings = s;
  audit(team, { by, action: "Ubah aturan jam kerja", detail: `Mulai ${s.shiftStart}, ${s.shiftHours} jam, toleransi ${s.lateGraceMinutes} menit` });
  return s;
}

/** The employee record linked to a login account (self-service clock in/out). */
export function employeeForUser(db: DB, userId: string): Employee | null {
  return (db.team?.employees ?? []).find((e) => e.userId === userId && e.active) ?? null;
}
