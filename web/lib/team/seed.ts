import { stampCreator, type PoApproval } from "../approvals";
import { nextNumber } from "../inventory/store";
import type { DB, PurchaseOrder } from "../types";
import { addLine, createRun } from "./payroll";
import { hashPin } from "./pin";
import { jktDate, jktInstant, prevPeriod } from "./time";
import type { AttendanceEntry, Employee, TeamState } from "./types";

/** PIN of every demo employee on the kiosk (shown on the kiosk in the demo tenant only). */
export const DEMO_PIN = "2468";

const DAY = 86400 * 1000;

function prng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hm = (m: number) => `${String(Math.floor((((m % 1440) + 1440) % 1440) / 60)).padStart(2, "0")}:${String((((m % 1440) + 1440) % 1440) % 60).padStart(2, "0")}`;

/**
 * Demo team for the seed (deterministic for a given `now`): four employees on three pay types, attendance
 * from the first day of last month to today (late arrivals, overtime, leave, a night shift, one forgotten
 * clock-out), a kasbon, and a draft payroll for last month. In the demo tenant only, purchase approvals
 * are switched on and one PO waits for approval; every other tenant starts with approvals off.
 */
export function withTeam(now: Date, db: DB, opts: { tenantId: string }): DB {
  const t = now.getTime();
  const today = jktDate(t);
  const period = prevPeriod(today.slice(0, 7));
  const created = new Date(t - 400 * DAY).toISOString();
  const salt = (id: string) => Buffer.from(`demo-salt-${id}`.padEnd(16, "0").slice(0, 16));
  const emp = (e: Omit<Employee, "createdAt" | "active" | "pinHash">): Employee => ({ ...e, active: true, createdAt: created, pinHash: hashPin(DEMO_PIN, opts.tenantId, e.id, salt(e.id)) });
  const employees: Employee[] = [
    emp({ id: "emp_rina", name: "Rina Kartika", position: "Admin gudang", phone: "0812-7710-2231", payType: "monthly", rate: 4_800_000, overtimeRate: 30_000, bankName: "BCA", bankAccount: "7310228841", startDate: "2025-02-03" }),
    emp({ id: "emp_agus", name: "Agus Setiawan", position: "Staf packing", phone: "0857-1120-4409", payType: "daily", rate: 160_000, overtimeRate: 25_000, bankName: "BRI", bankAccount: "002301009988507", startDate: "2025-06-16" }),
    emp({ id: "emp_dimas", name: "Dimas Prakoso", position: "Staf gudang, shift malam", phone: "0813-4402-7781", payType: "hourly", rate: 22_000, overtimeRate: 33_000, bankName: "Mandiri", bankAccount: "1270011223344", startDate: "2025-09-01", shiftStart: "22:00" }),
    emp({ id: "emp_siti", name: "Siti Rahmawati", position: "Staf packing", phone: "0821-3390-1145", payType: "monthly", rate: 3_600_000, overtimeRate: 22_000, bankName: "BCA", bankAccount: "5120093317", startDate: `${period}-10` }),
  ];

  const rnd = prng(20261203);
  const attendance: AttendanceEntry[] = [];
  let n = 0;
  const push = (e: Omit<AttendanceEntry, "id" | "source" | "note" | "createdAt" | "createdBy"> & { note?: string }) =>
    attendance.push({ id: `att_seed_${++n}`, source: n % 3 === 0 ? "self" : "kiosk", note: "", createdAt: e.clockIn ?? `${e.date}T01:00:00.000Z`, createdBy: "Kiosk (Akun Demo)", ...e });
  const leave: Record<string, Record<string, "cuti" | "sakit" | "izin">> = { emp_rina: {}, emp_agus: {}, emp_siti: {}, emp_dimas: {} };
  leave.emp_agus[`${period}-06`] = "sakit";
  leave.emp_rina[`${period}-20`] = "cuti";
  leave.emp_rina[`${period}-21`] = "cuti";
  leave.emp_siti[`${period}-24`] = "izin";
  const forgottenDay = jktDate(t - 5 * DAY);

  for (let d = Date.parse(`${period}-01T00:00:00Z`); ; d += DAY) {
    const date = new Date(d).toISOString().slice(0, 10);
    if (date > today) break;
    if (new Date(d).getUTCDay() === 0) continue; // Sunday off
    for (const e of employees) {
      if (date < e.startDate) continue;
      const lv = leave[e.id][date];
      if (lv) {
        push({ employeeId: e.id, date, kind: lv, clockIn: null, clockOut: null, note: lv === "sakit" ? "Surat dokter" : "" });
        continue;
      }
      if (date === today && e.id === "emp_siti") continue; // not in yet today
      const startMin = e.id === "emp_dimas" ? 22 * 60 : 8 * 60;
      const late = rnd() < 0.12;
      const inMin = startMin + (late ? 12 + Math.floor(rnd() * 28) : -15 + Math.floor(rnd() * 20));
      const overtime = rnd() < 0.18 ? 60 + Math.floor(rnd() * 90) : 0;
      const outMin = inMin + 480 + overtime + Math.floor(rnd() * 12) - 4;
      const clockIn = jktInstant(date, hm(inMin), Math.floor(inMin / 1440));
      if (Date.parse(clockIn) > t) continue;
      let clockOut: string | null = jktInstant(date, hm(outMin), Math.floor(outMin / 1440));
      if (Date.parse(clockOut) > t) clockOut = null;
      if (date === forgottenDay && e.id === "emp_agus") clockOut = null;
      push({ employeeId: e.id, date, kind: "work", clockIn, clockOut });
    }
  }

  const team: TeamState = {
    employees,
    attendance,
    payrollRuns: [],
    advances: [{ id: "adv_seed_1", employeeId: "emp_agus", date: `${period}-12`, amount: 500_000, note: "Biaya berobat anak", createdAt: jktInstant(`${period}-12`, "10:00"), createdBy: "Akun Demo" }],
    audit: [{ at: jktInstant(`${period}-12`, "10:00"), by: "Akun Demo", action: "Kasbon", employeeId: "emp_agus", detail: "Agus Setiawan: Rp\u00a0500.000 (Biaya berobat anak)" }],
  };
  db.team = team;

  // Draft payroll for last month, with a bonus, a manual deduction and a kasbon repayment.
  const runAt = t - 2 * 3600 * 1000;
  const run = createRun(db, period, "Akun Demo", runAt);
  run.id = "pay_seed_1";
  addLine(db, run.id, "emp_rina", { kind: "bonus", label: "Bonus Harbolnas", amount: 250_000 }, "Akun Demo");
  addLine(db, run.id, "emp_dimas", { kind: "potongan", label: "BPJS Ketenagakerjaan (manual)", amount: 45_000 }, "Akun Demo");
  addLine(db, run.id, "emp_agus", { kind: "kasbon", label: "Cicilan kasbon", amount: 200_000 }, "Akun Demo");
  let ln = 0;
  for (const i of run.items) for (const l of i.lines) l.id = `pl_seed_${++ln}`;
  for (const l of run.log) l.at = new Date(runAt).toISOString();

  if (opts.tenantId === "demo") {
    db.settings.purchaseApproval = { enabled: true, threshold: 5_000_000, gudangAll: true, adminCanApprove: true };
    const pos = (db.purchaseOrders ??= []);
    if ((db.suppliers ?? []).some((s) => s.id === "sup_tekstil") && db.products.some((p) => p.sku === "KAO-BSC-NAV-L")) {
      const at = new Date(t - 3 * 3600 * 1000).toISOString();
      const requester = { userId: "u_demo_rina", name: "Rina Kartika", role: "gudang" as const };
      const po: PurchaseOrder = {
        id: "po_seed_7",
        number: nextNumber(pos.map((p) => p.number), "PO", now),
        supplierId: "sup_tekstil",
        warehouseId: db.settings.defaultWarehouseId,
        status: "draft",
        createdAt: at,
        orderedAt: null,
        expectedAt: null,
        closedAt: null,
        note: "Stok kaos basic untuk Harbolnas",
        lines: [
          { sku: "KAO-BSC-HTM-L", qty: 120, unitCost: 28000, receivedQty: 0 },
          { sku: "KAO-BSC-NAV-L", qty: 100, unitCost: 28000, receivedQty: 0 },
        ],
        receipts: [],
      };
      stampCreator(po, requester);
      const approval: PoApproval = {
        state: "pending",
        requestedAt: at,
        requestedBy: requester,
        total: 6_160_000,
        key: `sup_tekstil|${po.warehouseId}|KAO-BSC-HTM-L:120:28000|KAO-BSC-NAV-L:100:28000`,
        log: [{ at, by: requester.name, role: "gudang", action: "submit", note: "Stok kaos menipis menjelang Harbolnas" }],
      };
      po.approval = approval;
      pos.push(po);
    }
  }
  return db;
}

const SEED_EMPLOYEES = new Set(["emp_rina", "emp_agus", "emp_dimas", "emp_siti"]);

/** "Hapus data demo": drop the demo employees with their attendance, kasbon and payroll; real records stay. */
export function wipeTeamDemo(db: DB) {
  const t = db.team;
  if (!t) return;
  t.employees = (t.employees ?? []).filter((e) => !SEED_EMPLOYEES.has(e.id));
  t.attendance = (t.attendance ?? []).filter((a) => !SEED_EMPLOYEES.has(a.employeeId));
  t.advances = (t.advances ?? []).filter((a) => !SEED_EMPLOYEES.has(a.employeeId));
  t.payrollRuns = (t.payrollRuns ?? []).filter((r) => r.id !== "pay_seed_1").map((r) => ({ ...r, items: r.items.filter((i) => !SEED_EMPLOYEES.has(i.employeeId)) }));
  if (t.audit) t.audit = t.audit.filter((a) => !a.employeeId || !SEED_EMPLOYEES.has(a.employeeId));
  if (t.kiosk) t.kiosk = { fails: {}, recent: [] };
}
