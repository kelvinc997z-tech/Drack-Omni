import { toCsv } from "../finance/csv";
import type { DB, Expense } from "../types";
import { findEmployee, recapFor, rid, type Recap } from "./attendance";
import { audit, teamOf } from "./store";
import { daysBetween, isDateKey, isPeriod, periodBounds, periodLabel } from "./time";
import type { Employee, PayLine, PayLineKind, PayrollItem, PayrollRun, TeamState } from "./types";

// Payroll per period (calendar month). Pure functions over the tenant DB.
//
// Base pay
//   monthly: rate, pro rata by calendar days when the employee started during the period
//   daily:   rate × days present (cuti/sakit/izin unpaid; add an allowance line to pay them)
//   hourly:  rate × regular hours (hours worked minus overtime)
// Overtime: overtimeRate × overtime hours (minutes beyond shiftHours per day, from the recap).
// Lines (manual): tunjangan, bonus (+), potongan (−, e.g. PPh21/BPJS entered by hand: no tax or BPJS is
// calculated), kasbon (− repayment of a cash advance, capped at the advance balance still open).
//   gross = base + overtime + tunjangan + bonus
//   net   = gross − potongan − kasbon            (take-home, on the payslip)
//   cost  = gross − potongan = net + kasbon      (salary expense booked in finance when paid)
// The advance itself is cash lent, not an expense; its repayment is part of the wage already booked.
// Status: draft (recompute, edit lines) → approved (frozen) → paid (expense created). approved → draft reopens.

export const PAY_TYPE_LABEL: Record<Employee["payType"], string> = { monthly: "Bulanan", daily: "Harian", hourly: "Per jam" };
export const RATE_UNIT: Record<Employee["payType"], string> = { monthly: "/ bulan", daily: "/ hari", hourly: "/ jam" };
export const LINE_LABEL: Record<PayLineKind, string> = { tunjangan: "Tunjangan", bonus: "Bonus", potongan: "Potongan", kasbon: "Bayar kasbon" };
export const RUN_STATUS_LABEL: Record<PayrollRun["status"], string> = { draft: "Draft", approved: "Disetujui", paid: "Dibayar" };
export const PAYROLL_EXPENSE_TAG = "payroll:";

const sum = (lines: PayLine[], kinds: PayLineKind[]) => lines.filter((l) => kinds.includes(l.kind)).reduce((a, l) => a + l.amount, 0);

/** Days of `period` from the employee's start date (whole period when they started before it, 0 when after). */
export function eligibleDays(startDate: string, period: string) {
  const { start, end, days } = periodBounds(period);
  if (startDate > end) return 0;
  if (startDate <= start) return days;
  return daysBetween(startDate, end);
}

export function computeItem(emp: Employee, recap: Recap, period: string, lines: PayLine[] = []): PayrollItem {
  const { days } = periodBounds(period);
  const eligible = eligibleDays(emp.startDate, period);
  const regularMinutes = recap.workedMinutes - recap.overtimeMinutes;
  const base = emp.payType === "monthly" ? Math.round((emp.rate * eligible) / days) : emp.payType === "daily" ? emp.rate * recap.daysPresent : Math.round((emp.rate * regularMinutes) / 60);
  const overtimePay = Math.round((emp.overtimeRate * recap.overtimeMinutes) / 60);
  const gross = base + overtimePay + sum(lines, ["tunjangan", "bonus"]);
  const deductions = sum(lines, ["potongan"]);
  const kasbon = sum(lines, ["kasbon"]);
  return {
    employeeId: emp.id,
    name: emp.name,
    position: emp.position,
    payType: emp.payType,
    rate: emp.rate,
    overtimeRate: emp.overtimeRate,
    ...(emp.bankName ? { bankName: emp.bankName } : {}),
    ...(emp.bankAccount ? { bankAccount: emp.bankAccount } : {}),
    daysPresent: recap.daysPresent,
    workedMinutes: recap.workedMinutes,
    overtimeMinutes: recap.overtimeMinutes,
    lateCount: recap.lateCount,
    lateMinutes: recap.lateMinutes,
    leaveDays: recap.leaveDays,
    forgotten: recap.forgotten,
    eligibleDays: eligible,
    periodDays: days,
    base,
    overtimePay,
    lines,
    gross,
    deductions,
    kasbon,
    net: gross - deductions - kasbon,
  };
}

/** Salary cost of a slip for the P&L: gross minus potongan (the kasbon repaid is part of the wage). */
export const itemCost = (i: PayrollItem) => i.gross - i.deductions;

export function runTotals(run: Pick<PayrollRun, "items">) {
  const t = { base: 0, overtime: 0, allowances: 0, deductions: 0, kasbon: 0, gross: 0, net: 0, cost: 0 };
  for (const i of run.items) {
    t.base += i.base;
    t.overtime += i.overtimePay;
    t.allowances += sum(i.lines, ["tunjangan", "bonus"]);
    t.deductions += i.deductions;
    t.kasbon += i.kasbon;
    t.gross += i.gross;
    t.net += i.net;
    t.cost += itemCost(i);
  }
  return t;
}

// ---- Advances (kasbon) -------------------------------------------------------------------------

/** Open advance balance: advances given minus kasbon repaid on paid payslips. */
export function advanceBalance(team: TeamState, employeeId: string) {
  const given = team.advances.filter((a) => a.employeeId === employeeId).reduce((s, a) => s + a.amount, 0);
  const repaid = team.payrollRuns.filter((r) => r.status === "paid").reduce((s, r) => s + (r.items.find((i) => i.employeeId === employeeId)?.kasbon ?? 0), 0);
  return given - repaid;
}

/** What a run may still deduct as kasbon: the balance minus kasbon on other unpaid runs. */
export function advanceAvailable(team: TeamState, employeeId: string, exceptRunId?: string) {
  const reserved = team.payrollRuns.filter((r) => r.status !== "paid" && r.id !== exceptRunId).reduce((s, r) => s + (r.items.find((i) => i.employeeId === employeeId)?.kasbon ?? 0), 0);
  return advanceBalance(team, employeeId) - reserved;
}

export function addAdvance(team: TeamState, input: { employeeId: string; date: string; amount: number; note: string }, by: string, now = Date.now()) {
  const emp = findEmployee(team, input.employeeId);
  if (!isDateKey(input.date)) throw new Error("Tanggal tidak valid");
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new Error("Nominal kasbon harus lebih dari 0");
  if (input.amount > 1_000_000_000) throw new Error("Nominal kasbon terlalu besar");
  const a = { id: rid("adv"), employeeId: emp.id, date: input.date, amount: input.amount, note: input.note.trim().slice(0, 200), createdAt: new Date(now).toISOString(), createdBy: by };
  team.advances.push(a);
  audit(team, { by, action: "Kasbon", employeeId: emp.id, detail: `${emp.name}: Rp${input.amount.toLocaleString("id-ID")}${a.note ? ` (${a.note})` : ""}` });
  return a;
}

// ---- Runs ---------------------------------------------------------------------------------------

function findRun(team: TeamState, id: string) {
  const r = team.payrollRuns.find((x) => x.id === id);
  if (!r) throw new Error("Penggajian tidak ditemukan");
  return r;
}

function requireDraft(run: PayrollRun) {
  if (run.status !== "draft") throw new Error(run.status === "paid" ? "Penggajian ini sudah dibayar" : "Penggajian sudah disetujui. Buka lagi sebagai draft untuk mengubah.");
}

/** Employees on a run: active ones employed by the period's end, plus inactive ones with attendance in it. */
function employeesFor(team: TeamState, period: string) {
  const { end } = periodBounds(period);
  return team.employees.filter((e) => e.startDate <= end && (e.active || team.attendance.some((a) => a.employeeId === e.id && a.date.startsWith(`${period}-`))));
}

const log = (run: PayrollRun, by: string, action: string, note?: string, now = Date.now()) => run.log.push({ at: new Date(now).toISOString(), by, action, ...(note ? { note } : {}) });

export function createRun(db: DB, period: string, by: string, now = Date.now()): PayrollRun {
  const team = teamOf(db);
  if (!isPeriod(period)) throw new Error("Periode tidak valid");
  if (period > new Date(now + 7 * 3600 * 1000).toISOString().slice(0, 7)) throw new Error("Periode belum dimulai");
  if (team.payrollRuns.some((r) => r.period === period)) throw new Error(`Penggajian ${periodLabel(period)} sudah ada. Buka yang itu.`);
  const emps = employeesFor(team, period);
  if (!emps.length) throw new Error("Belum ada karyawan untuk periode ini. Tambahkan karyawan dulu.");
  const seq = team.payrollRuns.filter((r) => r.period.slice(0, 4) === period.slice(0, 4)).length + 1;
  const run: PayrollRun = {
    id: rid("pay"),
    number: `GJ-${period.replace("-", "")}-${String(seq).padStart(2, "0")}`,
    period,
    status: "draft",
    createdAt: new Date(now).toISOString(),
    createdBy: by,
    items: emps.map((e) => computeItem(e, recapFor(team, e, period, now), period)),
    log: [],
  };
  log(run, by, "Dihitung", `${run.items.length} karyawan`, now);
  team.payrollRuns.push(run);
  return run;
}

/** Recompute base and overtime from current attendance and employee data; manual lines stay. */
export function recomputeRun(db: DB, runId: string, by: string, now = Date.now()) {
  const team = teamOf(db);
  const run = findRun(team, runId);
  requireDraft(run);
  const lines = new Map(run.items.map((i) => [i.employeeId, i.lines]));
  run.items = employeesFor(team, run.period).map((e) => computeItem(e, recapFor(team, e, run.period, now), run.period, lines.get(e.id) ?? []));
  log(run, by, "Dihitung ulang", undefined, now);
  return run;
}

export function addLine(db: DB, runId: string, employeeId: string, input: { kind: string; label: string; amount: number }, by: string) {
  const team = teamOf(db);
  const run = findRun(team, runId);
  requireDraft(run);
  const item = run.items.find((i) => i.employeeId === employeeId);
  if (!item) throw new Error("Karyawan tidak ada di penggajian ini");
  if (!(Object.keys(LINE_LABEL) as string[]).includes(input.kind)) throw new Error("Jenis baris tidak valid");
  const kind = input.kind as PayLineKind;
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new Error("Nominal harus lebih dari 0");
  const label = input.label.trim().slice(0, 80) || LINE_LABEL[kind];
  if (kind === "kasbon") {
    const avail = advanceAvailable(team, employeeId, run.id) - item.kasbon;
    if (input.amount > avail) throw new Error(avail > 0 ? `Sisa kasbon ${item.name} yang bisa dipotong Rp${avail.toLocaleString("id-ID")}` : `${item.name} tidak punya sisa kasbon`);
  }
  const lines = [...item.lines, { id: rid("pl"), kind, label, amount: input.amount }];
  // Base and overtime stay as computed (recompute is its own step); only the line totals change.
  const r = rebalance(item, lines);
  const net = r.gross - r.deductions - r.kasbon;
  if (net < 0) throw new Error(`Potongan melebihi gaji kotor ${item.name}`);
  Object.assign(item, { lines, ...r, net });
  log(run, by, `Tambah ${LINE_LABEL[kind].toLowerCase()}`, `${item.name}: ${label} Rp${input.amount.toLocaleString("id-ID")}`);
}

function rebalance(item: PayrollItem, lines: PayLine[]) {
  const gross = item.base + item.overtimePay + sum(lines, ["tunjangan", "bonus"]);
  return { gross, deductions: sum(lines, ["potongan"]), kasbon: sum(lines, ["kasbon"]) };
}

export function removeLine(db: DB, runId: string, employeeId: string, lineId: string, by: string) {
  const team = teamOf(db);
  const run = findRun(team, runId);
  requireDraft(run);
  const item = run.items.find((i) => i.employeeId === employeeId);
  const line = item?.lines.find((l) => l.id === lineId);
  if (!item || !line) throw new Error("Baris tidak ditemukan");
  const lines = item.lines.filter((l) => l.id !== lineId);
  const r = rebalance(item, lines);
  const net = r.gross - r.deductions - r.kasbon;
  if (net < 0) throw new Error(`Potongan melebihi gaji kotor ${item.name}`);
  Object.assign(item, { lines, ...r, net });
  log(run, by, "Hapus baris", `${item.name}: ${line.label}`);
}

export function approveRun(db: DB, runId: string, by: string, now = Date.now()) {
  const run = findRun(teamOf(db), runId);
  requireDraft(run);
  if (run.items.some((i) => i.net < 0)) throw new Error("Ada gaji bersih negatif. Periksa potongan.");
  run.status = "approved";
  run.approvedAt = new Date(now).toISOString();
  run.approvedBy = by;
  log(run, by, "Disetujui", undefined, now);
}

export function reopenRun(db: DB, runId: string, by: string, now = Date.now()) {
  const run = findRun(teamOf(db), runId);
  if (run.status !== "approved") throw new Error("Hanya penggajian yang sudah disetujui dan belum dibayar yang bisa dibuka lagi");
  run.status = "draft";
  delete run.approvedAt;
  delete run.approvedBy;
  log(run, by, "Dibuka lagi sebagai draft", undefined, now);
}

export function deleteRun(db: DB, runId: string) {
  const team = teamOf(db);
  const run = findRun(team, runId);
  if (run.status === "paid") throw new Error("Penggajian yang sudah dibayar tidak bisa dihapus");
  team.payrollRuns.splice(team.payrollRuns.indexOf(run), 1);
}

/**
 * Salary expenses entered by hand (category "gaji", not created by a payroll run) dated in the run's
 * period or in the month it is paid. Paying the run on top of them would count salaries twice in the P&L.
 */
export function salaryDuplicates(db: DB, run: Pick<PayrollRun, "period">, paidDate?: string): Expense[] {
  const months = new Set([run.period, paidDate?.slice(0, 7)].filter(Boolean));
  return (db.expenses ?? []).filter((e) => e.category === "gaji" && !e.payrollRunId && months.has(e.date.slice(0, 7)));
}

/**
 * Mark an approved run paid: one expense (category "gaji", amount = salary cost) dated `paidDate` goes to
 * finance, linked to the run so it is never booked twice. Manual salary expenses in the same months
 * block it until `confirmDuplicates` (the Owner checked they are not the same salaries, or deleted them).
 */
export function payRun(db: DB, runId: string, input: { paidDate: string; confirmDuplicates?: boolean }, by: string, now = Date.now()) {
  const team = teamOf(db);
  const run = findRun(team, runId);
  if (run.status === "paid") throw new Error("Penggajian ini sudah dibayar");
  if (run.status !== "approved") throw new Error("Setujui penggajian dulu sebelum menandai dibayar");
  if (!isDateKey(input.paidDate)) throw new Error("Tanggal bayar tidak valid");
  if (input.paidDate > new Date(now + 7 * 3600 * 1000).toISOString().slice(0, 10)) throw new Error("Tanggal bayar belum terjadi");
  const dup = salaryDuplicates(db, run, input.paidDate);
  if (dup.length && !input.confirmDuplicates) {
    throw new Error(`Sudah ada ${dup.length} pengeluaran gaji yang dicatat manual di bulan ini (${dup.map((e) => `${e.date} Rp${e.amount.toLocaleString("id-ID")}`).join(", ")}). Hapus yang sama di Pengeluaran, atau centang konfirmasi bila memang berbeda, supaya gaji tidak terhitung dua kali di laba rugi.`);
  }
  const t = runTotals(run);
  const expense: Expense = {
    id: rid("ex"),
    date: input.paidDate,
    category: "gaji",
    amount: t.cost,
    note: `Gaji tim ${periodLabel(run.period)} (${run.items.length} orang), ${run.number}`,
    storeId: null,
    createdAt: new Date(now).toISOString(),
    createdBy: by,
    payrollRunId: run.id,
  };
  if (expense.amount > 0) (db.expenses ??= []).push(expense);
  run.status = "paid";
  run.paidAt = expense.createdAt;
  run.paidBy = by;
  run.paidDate = input.paidDate;
  if (expense.amount > 0) run.expenseId = expense.id;
  log(run, by, "Ditandai dibayar", `${input.paidDate}, biaya gaji Rp${t.cost.toLocaleString("id-ID")} masuk Pengeluaran${dup.length ? ` (${dup.length} pengeluaran gaji manual dikonfirmasi berbeda)` : ""}`, now);
  return expense;
}

export function payrollCsv(run: PayrollRun) {
  const rows: unknown[][] = [["Periode", "No.", "Nama", "Posisi", "Jenis gaji", "Tarif", "Hari hadir", "Jam kerja", "Jam lembur", "Terlambat (kali)", "Cuti/sakit/izin (hari)", "Gaji pokok", "Lembur", "Tunjangan & bonus", "Potongan", "Kasbon", "Gaji bersih", "Bank", "No. rekening"]];
  for (const i of run.items) {
    rows.push([run.period, run.number, i.name, i.position, PAY_TYPE_LABEL[i.payType], i.rate, i.daysPresent, (i.workedMinutes / 60).toFixed(2), (i.overtimeMinutes / 60).toFixed(2), i.lateCount, i.leaveDays, i.base, i.overtimePay, sum(i.lines, ["tunjangan", "bonus"]), i.deductions, i.kasbon, i.net, i.bankName ?? "", i.bankAccount ?? ""]);
  }
  const t = runTotals(run);
  rows.push(["", "", "Total", "", "", "", "", "", "", "", "", t.base, t.overtime, t.allowances, t.deductions, t.kasbon, t.net, "", ""]);
  return toCsv(rows);
}
