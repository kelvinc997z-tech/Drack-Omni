"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assertPermission, inSessionTenant, type Access } from "@/lib/auth/access";
import { field, guarded, rupiahField, type GuardedResult } from "@/lib/auth/guarded-action";
import { loadUsers, userTenant } from "@/lib/auth/users";
import { writeDB } from "@/lib/db";
import { mutate } from "@/lib/store/snapshot";
import { addEntry, clockIn, clockOut, correctEntry, deleteEntry, type EntryInput } from "@/lib/team/attendance";
import { createEmployee, employeeForUser, saveTeamSettings, setEmployeePin, updateEmployee, type EmployeeInput } from "@/lib/team/employees";
import { kioskPunch, type KioskResult } from "@/lib/team/kiosk";
import { addAdvance, addLine, approveRun, createRun, deleteRun, payRun, recomputeRun, removeLine, reopenRun } from "@/lib/team/payroll";
import { teamOf } from "@/lib/team/store";
import { jktTime, periodLabel } from "@/lib/team/time";
import { rupiah } from "@/lib/format";
import type { EntryKind } from "@/lib/team/types";

// Team attendance and payroll actions. Every action checks the session and permission first and runs
// in the session's tenant: team.manage (Owner/Admin) for employees, corrections and payroll; team.attendance
// (every role) for the own clock button and the kiosk.

const actor = ({ session }: Access) => session.name || session.email;

function intField(f: FormData, k: string, label: string) {
  const raw = field(f, k);
  const n = Number(raw);
  if (raw === "" || !Number.isInteger(n)) throw new Error(`${label} tidak valid`);
  return n;
}

function employeeInput(f: FormData, access: Access): EmployeeInput {
  const userId = field(f, "userId") || null;
  if (userId) {
    const u = loadUsers().find((x) => x.id === userId);
    if (!u || userTenant(u) !== access.tenantId) throw new Error("Akun pengguna tidak ditemukan");
  }
  return {
    name: field(f, "name"),
    position: field(f, "position"),
    phone: field(f, "phone"),
    userId,
    payType: field(f, "payType"),
    rate: rupiahField(f, "rate", "Tarif gaji"),
    overtimeRate: field(f, "overtimeRate") ? rupiahField(f, "overtimeRate", "Tarif lembur") : 0,
    bankName: field(f, "bankName"),
    bankAccount: field(f, "bankAccount"),
    startDate: field(f, "startDate"),
    shiftStart: field(f, "shiftStart"),
    ...(f.has("active") ? { active: field(f, "active") === "1" } : {}),
  };
}

export async function saveEmployeeAction(_: GuardedResult, f: FormData) {
  return guarded("team.manage", (access) => {
    const id = field(f, "id");
    const input = employeeInput(f, access);
    const pin = field(f, "pin");
    return writeDB((db) => {
      const e = id ? updateEmployee(db, id, input, actor(access)) : createEmployee(db, input, actor(access));
      if (!id && pin) setEmployeePin(db, access.tenantId, e.id, pin, actor(access));
      return { message: id ? `Data ${e.name} disimpan` : `${e.name} ditambahkan`, id: e.id };
    });
  });
}

export async function setPinAction(_: GuardedResult, f: FormData) {
  return guarded("team.manage", (access) => {
    const pin = field(f, "pin");
    const remove = field(f, "op") === "remove";
    if (!remove && pin !== field(f, "pin2")) throw new Error("Ulangi PIN yang sama di kolom kedua");
    const e = writeDB((db) => setEmployeePin(db, access.tenantId, field(f, "id"), remove ? null : pin, actor(access)));
    return remove ? `PIN ${e.name} dihapus. ${e.name} tidak bisa absen di kiosk sampai PIN diatur lagi.` : `PIN kiosk ${e.name} disimpan`;
  });
}

export async function saveTeamSettingsAction(_: GuardedResult, f: FormData) {
  return guarded("team.manage", (access) => {
    writeDB((db) =>
      saveTeamSettings(db, { shiftStart: field(f, "shiftStart"), shiftHours: intField(f, "shiftHours", "Jam kerja normal"), lateGraceMinutes: intField(f, "lateGraceMinutes", "Toleransi terlambat"), maxShiftHours: intField(f, "maxShiftHours", "Batas lupa absen pulang") }, actor(access)),
    );
    return "Aturan jam kerja disimpan. Rekap dan lembur dihitung dengan aturan baru.";
  });
}

export async function addAdvanceAction(_: GuardedResult, f: FormData) {
  return guarded("team.manage", (access) => {
    writeDB((db) => addAdvance(teamOf(db), { employeeId: field(f, "employeeId"), date: field(f, "date"), amount: rupiahField(f, "amount", "Nominal kasbon"), note: field(f, "note") }, actor(access)));
    return "Kasbon dicatat. Potong lewat baris Bayar kasbon di penggajian.";
  });
}

// ---- Clock in/out ------------------------------------------------------------------------------

/** The signed-in user's own clock button (needs an employee record linked to the account). */
export async function selfClockAction(_: GuardedResult, f: FormData) {
  return guarded("team.attendance", (access) => {
    const op = field(f, "op");
    return writeDB((db) => {
      const emp = employeeForUser(db, access.session.userId);
      if (!emp) throw new Error("Akun Anda belum ditautkan ke data karyawan. Minta Owner atau Admin menautkannya di halaman Karyawan.");
      const p = { now: Date.now(), source: "self" as const, by: actor(access) };
      const e = op === "out" ? clockOut(teamOf(db), emp.id, p) : clockIn(teamOf(db), emp.id, p);
      return op === "out" ? `Absen pulang pukul ${jktTime(e.clockOut!)}` : `Absen masuk pukul ${jktTime(e.clockIn!)}`;
    });
  });
}

/**
 * Kiosk punch. Not wrapped in guarded(): a wrong PIN must still be saved (rate limit), so the result is
 * returned instead of thrown and the document is written either way.
 */
export async function kioskPunchAction(employeeId: string, pin: string): Promise<KioskResult> {
  try {
    const r = await inSessionTenant(() =>
      mutate(async () => {
        const access = await assertPermission("team.attendance");
        return writeDB((db) => kioskPunch(db, access.tenantId, String(employeeId), String(pin), actor(access)));
      }),
    );
    if (r.ok) revalidatePath("/", "layout");
    return r;
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

// ---- Owner/Admin: entries ----------------------------------------------------------------------

export async function addEntryAction(_: GuardedResult, f: FormData) {
  return guarded("team.manage", (access) => {
    const input: EntryInput = { employeeId: field(f, "employeeId"), date: field(f, "date"), kind: field(f, "kind") as EntryKind, timeIn: field(f, "timeIn") || undefined, timeOut: field(f, "timeOut") || undefined, note: field(f, "note") };
    const e = writeDB((db) => addEntry(teamOf(db), input, actor(access)));
    return e.kind === "work" ? "Absen dicatat" : "Catatan tidak masuk kerja disimpan";
  });
}

export async function correctEntryAction(_: GuardedResult, f: FormData) {
  return guarded("team.manage", (access) => {
    writeDB((db) => correctEntry(teamOf(db), field(f, "id"), { kind: (field(f, "kind") || undefined) as EntryKind | undefined, timeIn: field(f, "timeIn") || undefined, timeOut: field(f, "timeOut") || undefined, reason: field(f, "reason") }, actor(access)));
    return "Koreksi disimpan dan dicatat di riwayat";
  });
}

export async function deleteEntryAction(_: GuardedResult, f: FormData) {
  return guarded("team.manage", (access) => {
    writeDB((db) => deleteEntry(teamOf(db), field(f, "id"), field(f, "reason"), actor(access)));
    return "Absen dihapus dan dicatat di riwayat";
  });
}

// ---- Payroll -----------------------------------------------------------------------------------

export async function createRunAction(_: GuardedResult, f: FormData) {
  let target = "";
  const r = await guarded("team.manage", (access) => {
    const run = writeDB((db) => createRun(db, field(f, "period"), actor(access)));
    target = `/team/payroll/${run.id}`;
    return `Gaji ${periodLabel(run.period)} dihitung untuk ${run.items.length} karyawan`;
  });
  if (r?.ok && target) redirect(target);
  return r;
}

export async function runStepAction(_: GuardedResult, f: FormData) {
  return guarded("team.manage", (access) => {
    const id = field(f, "id");
    const by = actor(access);
    switch (field(f, "op")) {
      case "recompute":
        writeDB((db) => recomputeRun(db, id, by));
        return "Dihitung ulang dari absensi terbaru. Baris manual tetap.";
      case "approve":
        writeDB((db) => approveRun(db, id, by));
        return "Penggajian disetujui. Angka dikunci.";
      case "reopen":
        writeDB((db) => reopenRun(db, id, by));
        return "Dibuka lagi sebagai draft";
      case "pay": {
        const e = writeDB((db) => payRun(db, id, { paidDate: field(f, "paidDate"), confirmDuplicates: field(f, "confirmDuplicates") === "1" }, by));
        return `Ditandai dibayar. Biaya gaji ${rupiah(e.amount)} masuk Pengeluaran (kategori gaji).`;
      }
      default:
        throw new Error("Aksi tidak dikenal");
    }
  });
}

export async function deleteRunAction(_: GuardedResult, f: FormData) {
  let ok = false;
  const r = await guarded("team.manage", () => {
    writeDB((db) => deleteRun(db, field(f, "id")));
    ok = true;
    return "Draft penggajian dihapus";
  });
  if (r?.ok && ok) redirect("/team/payroll");
  return r;
}

export async function addPayLineAction(_: GuardedResult, f: FormData) {
  return guarded("team.manage", (access) => {
    writeDB((db) => addLine(db, field(f, "id"), field(f, "employeeId"), { kind: field(f, "kind"), label: field(f, "label"), amount: rupiahField(f, "amount", "Nominal") }, actor(access)));
    return "Baris ditambahkan";
  });
}

export async function removePayLineAction(_: GuardedResult, f: FormData) {
  return guarded("team.manage", (access) => {
    writeDB((db) => removeLine(db, field(f, "id"), field(f, "employeeId"), field(f, "lineId"), actor(access)));
    return "Baris dihapus";
  });
}
