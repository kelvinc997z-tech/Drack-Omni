import { describe, expect, it } from "vitest";
import { clockIn, clockOut } from "@/lib/team/attendance";
import { addAdvance, addLine, advanceAvailable, advanceBalance, approveRun, computeItem, createRun, deleteRun, eligibleDays, itemCost, payRun, payrollCsv, recomputeRun, removeLine, reopenRun, runTotals, salaryDuplicates } from "@/lib/team/payroll";
import { buildPnl } from "@/lib/finance/pnl";
import { jktInstant } from "@/lib/team/time";
import type { Employee } from "@/lib/team/types";
import { buildEmptyDB, buildSeed } from "@/lib/seed";
import type { DB } from "@/lib/types";

const at = (date: string, hhmm: string) => Date.parse(jktInstant(date, hhmm));
const NOW = at("2026-12-03", "10:00");

function emp(over: Partial<Employee>): Employee {
  return { id: "e", name: "E", position: "Staf", phone: "", payType: "daily", rate: 0, overtimeRate: 0, startDate: "2025-01-01", active: true, createdAt: "2025-01-01T00:00:00Z", ...over };
}
const recap = (r: Partial<{ daysPresent: number; workedMinutes: number; overtimeMinutes: number }>) => ({ employeeId: "e", daysPresent: 0, workedMinutes: 0, overtimeMinutes: 0, lateCount: 0, lateMinutes: 0, leave: { cuti: 0, sakit: 0, izin: 0 }, leaveDays: 0, forgotten: 0, days: [], ...r });

function dbWith(emps: Employee[]): DB {
  const db = buildEmptyDB();
  db.team = { employees: emps, attendance: [], payrollRuns: [], advances: [] };
  return db;
}
function work(db: DB, id: string, date: string, i: string, o: string) {
  clockIn(db.team!, id, { now: at(date, i), source: "admin", by: "T" });
  clockOut(db.team!, id, { now: at(date, o), source: "admin", by: "T" });
}

describe("pay computation", () => {
  it("monthly: full rate, pro rata by calendar days when starting mid-period", () => {
    expect(eligibleDays("2025-01-01", "2026-11")).toBe(30);
    expect(eligibleDays("2026-11-16", "2026-11")).toBe(15);
    expect(eligibleDays("2026-12-01", "2026-11")).toBe(0);
    expect(computeItem(emp({ payType: "monthly", rate: 3_000_000 }), recap({}), "2026-11").base).toBe(3_000_000);
    expect(computeItem(emp({ payType: "monthly", rate: 3_000_000, startDate: "2026-11-16" }), recap({}), "2026-11").base).toBe(1_500_000);
    expect(computeItem(emp({ payType: "monthly", rate: 3_100_000, startDate: "2026-10-11" }), recap({}), "2026-10").base).toBe(2_100_000); // 21/31
  });

  it("daily: rate × days present; overtime at the overtime rate", () => {
    const i = computeItem(emp({ payType: "daily", rate: 150_000, overtimeRate: 20_000 }), recap({ daysPresent: 22, workedMinutes: 22 * 480 + 90, overtimeMinutes: 90 }), "2026-11");
    expect(i.base).toBe(3_300_000);
    expect(i.overtimePay).toBe(30_000);
    expect(i.gross).toBe(3_330_000);
    expect(i.net).toBe(3_330_000);
  });

  it("hourly: regular hours at the rate, overtime hours at the overtime rate (not paid twice)", () => {
    const i = computeItem(emp({ payType: "hourly", rate: 20_000, overtimeRate: 30_000 }), recap({ daysPresent: 2, workedMinutes: 960 + 45, overtimeMinutes: 45 }), "2026-11");
    expect(i.base).toBe(320_000);
    expect(i.overtimePay).toBe(22_500);
  });

  it("lines: allowances add, potongan and kasbon subtract; cost for finance excludes potongan only", () => {
    const i = computeItem(emp({ payType: "daily", rate: 100_000 }), recap({ daysPresent: 10 }), "2026-11", [
      { id: "1", kind: "tunjangan", label: "Makan", amount: 200_000 },
      { id: "2", kind: "bonus", label: "Target", amount: 100_000 },
      { id: "3", kind: "potongan", label: "PPh21 (manual)", amount: 50_000 },
      { id: "4", kind: "kasbon", label: "Cicilan", amount: 150_000 },
    ]);
    expect(i).toMatchObject({ base: 1_000_000, gross: 1_300_000, deductions: 50_000, kasbon: 150_000, net: 1_100_000 });
    expect(itemCost(i)).toBe(1_250_000);
  });
});

describe("payroll run lifecycle", () => {
  function setup() {
    const db = dbWith([
      emp({ id: "m", name: "Bulanan", payType: "monthly", rate: 3_000_000, overtimeRate: 20_000 }),
      emp({ id: "d", name: "Harian", payType: "daily", rate: 150_000, overtimeRate: 20_000 }),
      emp({ id: "h", name: "Jam", payType: "hourly", rate: 20_000, overtimeRate: 30_000 }),
      emp({ id: "x", name: "Baru", payType: "monthly", rate: 3_000_000, startDate: "2026-12-01" }),
      emp({ id: "o", name: "Keluar", payType: "daily", rate: 150_000 }),
    ]);
    work(db, "m", "2026-11-02", "08:00", "18:00"); // 2h overtime
    work(db, "d", "2026-11-02", "08:00", "16:00");
    work(db, "d", "2026-11-03", "08:00", "16:00");
    work(db, "h", "2026-11-02", "08:00", "17:00"); // 8h + 1h overtime
    work(db, "o", "2026-11-04", "08:00", "16:00"); // inactive now, but worked in November
    db.team!.employees.find((e) => e.id === "o")!.active = false;
    return db;
  }

  it("draft from attendance: who is on it and what they earn", () => {
    const db = setup();
    const run = createRun(db, "2026-11", "Owner", NOW);
    expect(run.items.map((i) => i.employeeId)).toEqual(["m", "d", "h", "o"]);
    const by = Object.fromEntries(run.items.map((i) => [i.employeeId, i]));
    expect(by.m).toMatchObject({ base: 3_000_000, overtimePay: 40_000 });
    expect(by.d).toMatchObject({ base: 300_000, daysPresent: 2 });
    expect(by.h).toMatchObject({ base: 160_000, overtimePay: 30_000 });
    expect(by.o.base).toBe(150_000);
    expect(() => createRun(db, "2026-11", "Owner", NOW)).toThrow(/sudah ada/);
    expect(() => createRun(db, "2027-01", "Owner", NOW)).toThrow(/belum dimulai/);
    expect(() => createRun(dbWith([]), "2026-11", "Owner", NOW)).toThrow(/Belum ada karyawan/);
  });

  it("recompute picks up corrected attendance and keeps manual lines; approved runs are frozen until reopened", () => {
    const db = setup();
    const run = createRun(db, "2026-11", "Owner", NOW);
    addLine(db, run.id, "d", { kind: "bonus", label: "Rajin", amount: 50_000 }, "Owner");
    work(db, "d", "2026-11-05", "08:00", "16:00");
    recomputeRun(db, run.id, "Owner", NOW);
    const d = run.items.find((i) => i.employeeId === "d")!;
    expect(d.base).toBe(450_000);
    expect(d.lines).toHaveLength(1);
    expect(d.net).toBe(500_000);
    approveRun(db, run.id, "Owner", NOW);
    expect(() => addLine(db, run.id, "d", { kind: "bonus", label: "x", amount: 1 }, "Owner")).toThrow(/sudah disetujui/);
    expect(() => recomputeRun(db, run.id, "Owner", NOW)).toThrow(/sudah disetujui/);
    reopenRun(db, run.id, "Owner", NOW);
    removeLine(db, run.id, "d", d.lines[0].id, "Owner");
    expect(run.items.find((i) => i.employeeId === "d")!.net).toBe(450_000);
    expect(run.log.map((l) => l.action)).toEqual(["Dihitung", "Tambah bonus", "Dihitung ulang", "Disetujui", "Dibuka lagi sebagai draft", "Hapus baris"]);
  });

  it("deductions cannot exceed gross pay", () => {
    const db = setup();
    const run = createRun(db, "2026-11", "Owner", NOW);
    expect(() => addLine(db, run.id, "d", { kind: "potongan", label: "x", amount: 300_001 }, "Owner")).toThrow(/melebihi gaji kotor/);
    expect(() => addLine(db, run.id, "d", { kind: "potongan", label: "x", amount: 0 }, "Owner")).toThrow(/lebih dari 0/);
  });

  it("kasbon: repayment capped at the open balance, balance drops only when the run is paid", () => {
    const db = setup();
    addAdvance(db.team!, { employeeId: "d", date: "2026-11-10", amount: 250_000, note: "Pinjam" }, "Owner");
    const run = createRun(db, "2026-11", "Owner", NOW);
    expect(() => addLine(db, run.id, "m", { kind: "kasbon", label: "x", amount: 1 }, "Owner")).toThrow(/tidak punya sisa kasbon/);
    expect(() => addLine(db, run.id, "d", { kind: "kasbon", label: "x", amount: 250_001 }, "Owner")).toThrow(/Sisa kasbon Harian yang bisa dipotong Rp\s250.000/);
    addLine(db, run.id, "d", { kind: "kasbon", label: "Cicilan 1", amount: 100_000 }, "Owner");
    expect(() => addLine(db, run.id, "d", { kind: "kasbon", label: "x", amount: 150_001 }, "Owner")).toThrow(/Rp\s150.000/);
    expect(advanceBalance(db.team!, "d")).toBe(250_000);
    expect(advanceAvailable(db.team!, "d")).toBe(150_000);
    approveRun(db, run.id, "Owner", NOW);
    payRun(db, run.id, { paidDate: "2026-12-01" }, "Owner", NOW);
    expect(advanceBalance(db.team!, "d")).toBe(150_000);
    expect(() => addAdvance(db.team!, { employeeId: "d", date: "2026-12-01", amount: 0, note: "" }, "Owner")).toThrow();
  });
});

describe("payroll → finance expenses", () => {
  function approved() {
    const db = dbWith([emp({ id: "d", name: "Harian", payType: "daily", rate: 150_000 })]);
    work(db, "d", "2026-11-02", "08:00", "16:00");
    work(db, "d", "2026-11-03", "08:00", "16:00");
    const run = createRun(db, "2026-11", "Owner", NOW);
    addLine(db, run.id, "d", { kind: "potongan", label: "BPJS (manual)", amount: 10_000 }, "Owner");
    return { db, run };
  }

  it("paying needs approval; it creates one gaji expense (cost) linked to the run, once", () => {
    const { db, run } = approved();
    expect(() => payRun(db, run.id, { paidDate: "2026-12-01" }, "Owner", NOW)).toThrow(/Setujui/);
    approveRun(db, run.id, "Owner", NOW);
    expect(() => payRun(db, run.id, { paidDate: "2026-12-09" }, "Owner", NOW)).toThrow(/belum terjadi/);
    const e = payRun(db, run.id, { paidDate: "2026-12-01" }, "Owner", NOW);
    expect(e).toMatchObject({ category: "gaji", amount: 290_000, date: "2026-12-01", payrollRunId: run.id });
    expect(run).toMatchObject({ status: "paid", paidDate: "2026-12-01", expenseId: e.id });
    expect(runTotals(run)).toMatchObject({ gross: 300_000, net: 290_000, cost: 290_000 });
    expect(() => payRun(db, run.id, { paidDate: "2026-12-01" }, "Owner", NOW)).toThrow(/sudah dibayar/);
    expect(() => deleteRun(db, run.id)).toThrow(/tidak bisa dihapus/);
    expect(db.expenses!.filter((x) => x.payrollRunId === run.id)).toHaveLength(1);
    // The P&L of December includes the salaries once.
    const pnl = buildPnl(db, new Date("2026-11-30T17:00:00Z"), new Date("2026-12-31T16:59:59Z"));
    expect(pnl.total.expenses).toBe(290_000);
  });

  it("warns about salary expenses entered by hand in the same months until confirmed", () => {
    const { db, run } = approved();
    db.expenses = [{ id: "ex_manual", date: "2026-11-25", category: "gaji", amount: 300_000, note: "Gaji Harian", storeId: null, createdAt: "", createdBy: "Owner" }];
    approveRun(db, run.id, "Owner", NOW);
    expect(salaryDuplicates(db, run, "2026-12-01").map((e) => e.id)).toEqual(["ex_manual"]);
    expect(() => payRun(db, run.id, { paidDate: "2026-12-01" }, "Owner", NOW)).toThrow(/sudah ada 1 pengeluaran gaji.*dua kali/i);
    expect(run.status).toBe("approved");
    payRun(db, run.id, { paidDate: "2026-12-01", confirmDuplicates: true }, "Owner", NOW);
    expect(run.log.at(-1)!.note).toMatch(/dikonfirmasi berbeda/);
    // Expenses created by a payroll run never count as duplicates of the next run.
    expect(salaryDuplicates(db, { period: "2026-12" }, "2026-12-31").map((e) => e.id)).toEqual([]);
  });

  it("other expense categories and other months are not duplicates", () => {
    const { db, run } = approved();
    db.expenses = [
      { id: "a", date: "2026-11-25", category: "sewa", amount: 1, note: "", storeId: null, createdAt: "", createdBy: "" },
      { id: "b", date: "2026-10-25", category: "gaji", amount: 1, note: "", storeId: null, createdAt: "", createdBy: "" },
    ];
    expect(salaryDuplicates(db, run, "2026-12-01")).toEqual([]);
  });

  it("CSV export has a row per employee and a totals row, formulas neutralized", () => {
    const { db, run } = approved();
    run.items[0].name = "=HYPERLINK(1)";
    const csv = payrollCsv(run).trim().split("\n");
    expect(csv).toHaveLength(3);
    expect(csv[0]).toContain("Gaji bersih");
    expect(csv[1]).toContain("'=HYPERLINK(1)");
    expect(csv[2]).toContain("Total");
    void db;
  });
});

describe("demo seed", () => {
  it("has 4 employees, a month of attendance, one draft payroll with a kasbon; approvals only in the demo tenant", () => {
    const now = new Date("2026-12-03T03:00:00Z");
    const t1 = buildSeed(now);
    expect(t1.team!.employees).toHaveLength(4);
    expect(t1.team!.attendance.length).toBeGreaterThan(60);
    expect(t1.team!.attendance.some((a) => a.kind === "sakit")).toBe(true);
    expect(t1.team!.payrollRuns).toEqual([expect.objectContaining({ id: "pay_seed_1", period: "2026-11", status: "draft" })]);
    expect(t1.team!.payrollRuns[0].items.find((i) => i.employeeId === "emp_agus")!.kasbon).toBe(200_000);
    expect(t1.settings.purchaseApproval).toBeUndefined();
    expect(t1.purchaseOrders!.some((p) => p.approval)).toBe(false);
    const demo = buildSeed(now, { tenantId: "demo" });
    expect(demo.settings.purchaseApproval?.enabled).toBe(true);
    expect(demo.purchaseOrders!.filter((p) => p.approval?.state === "pending")).toHaveLength(1);
    expect(JSON.stringify(buildSeed(now, { tenantId: "demo" }))).toBe(JSON.stringify(demo));
  });
});
