// Team attendance and payroll (absensi & gaji tim gudang). Everything lives in the optional `DB.team`
// field of the tenant document, defaulted on read (lib/team/store.ts), so older documents need no migration.

export type PayType = "monthly" | "daily" | "hourly";

export type Employee = {
  id: string;
  name: string;
  position: string;
  phone: string;
  /** Login account of this employee, if any (warehouse staff often have none). */
  userId?: string | null;
  payType: PayType;
  /** Rupiah per month, per day present, or per hour worked (by payType). */
  rate: number;
  /** Rupiah per overtime hour. */
  overtimeRate: number;
  bankName?: string;
  bankAccount?: string;
  /** YYYY-MM-DD. */
  startDate: string;
  active: boolean;
  /** Shift start "HH:MM" for this employee (night shift); absent = TeamSettings.shiftStart. */
  shiftStart?: string;
  /** Kiosk PIN, salted scrypt over an HMAC with AUTH_SECRET (lib/team/pin.ts). Never the PIN itself. */
  pinHash?: string;
  createdAt: string;
};

export type LeaveKind = "cuti" | "sakit" | "izin";
export type EntryKind = "work" | LeaveKind;
export type AttendanceSource = "self" | "kiosk" | "admin";

export type AttendanceEdit = {
  at: string;
  by: string;
  reason: string;
  before: { kind: EntryKind; clockIn: string | null; clockOut: string | null };
  after: { kind: EntryKind; clockIn: string | null; clockOut: string | null };
};

export type AttendanceEntry = {
  id: string;
  employeeId: string;
  /** YYYY-MM-DD (Asia/Jakarta) of the clock-in; for leave, the day off. An overnight shift keeps its start date. */
  date: string;
  kind: EntryKind;
  clockIn: string | null;
  /** null while the shift is open (or when the clock-out was forgotten). */
  clockOut: string | null;
  source: AttendanceSource;
  note: string;
  createdAt: string;
  createdBy: string;
  /** Corrections by Owner/Admin, oldest first. */
  edits?: AttendanceEdit[];
};

export type TeamSettings = {
  /** Default shift start "HH:MM" (Asia/Jakarta). */
  shiftStart: string;
  /** Normal hours per day; time beyond it counts as overtime. */
  shiftHours: number;
  /** Minutes after shift start before a clock-in counts as late. */
  lateGraceMinutes: number;
  /** An open shift older than this is a forgotten clock-out. */
  maxShiftHours: number;
};

export type PayLineKind = "tunjangan" | "bonus" | "potongan" | "kasbon";
export type PayLine = { id: string; kind: PayLineKind; label: string; amount: number };

export type PayrollItem = {
  employeeId: string;
  name: string;
  position: string;
  payType: PayType;
  rate: number;
  overtimeRate: number;
  bankName?: string;
  bankAccount?: string;
  daysPresent: number;
  workedMinutes: number;
  overtimeMinutes: number;
  lateCount: number;
  lateMinutes: number;
  leaveDays: number;
  forgotten: number;
  /** Monthly pay: days of the period the employee was employed (pro rata for a start mid-month). */
  eligibleDays: number;
  periodDays: number;
  base: number;
  overtimePay: number;
  lines: PayLine[];
  /** base + overtimePay + tunjangan + bonus. */
  gross: number;
  /** potongan lines. */
  deductions: number;
  /** kasbon (advance) repaid through this slip. */
  kasbon: number;
  /** Take-home pay: gross − deductions − kasbon. */
  net: number;
};

export type PayrollRunStatus = "draft" | "approved" | "paid";
export type PayrollLog = { at: string; by: string; action: string; note?: string };

export type PayrollRun = {
  id: string;
  number: string;
  /** YYYY-MM. */
  period: string;
  status: PayrollRunStatus;
  createdAt: string;
  createdBy: string;
  items: PayrollItem[];
  log: PayrollLog[];
  approvedAt?: string;
  approvedBy?: string;
  paidAt?: string;
  paidBy?: string;
  /** YYYY-MM-DD the salaries were paid (the expense date). */
  paidDate?: string;
  /** Expense created in finance when marked paid (category "gaji"). */
  expenseId?: string;
};

/** Cash advance (kasbon) given to an employee; repaid by "kasbon" lines on paid payslips. */
export type Advance = { id: string; employeeId: string; date: string; amount: number; note: string; createdAt: string; createdBy: string };

export type TeamAudit = { at: string; by: string; action: string; employeeId?: string; detail: string };

export type KioskState = {
  /** Failed PIN attempts per employee in the current window. */
  fails: Record<string, { count: number; since: string; lockedUntil?: string }>;
  /** Times of recent failed attempts for the whole tenant (all employees), newest last. */
  recent: string[];
};

export type TeamState = {
  employees: Employee[];
  attendance: AttendanceEntry[];
  payrollRuns: PayrollRun[];
  advances: Advance[];
  settings?: Partial<TeamSettings>;
  audit?: TeamAudit[];
  kiosk?: KioskState;
};
