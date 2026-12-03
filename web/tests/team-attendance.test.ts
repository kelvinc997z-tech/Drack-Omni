import { describe, expect, it } from "vitest";
import { addEntry, clockIn, clockOut, correctEntry, currentShift, deleteEntry, lateMinutes, punch, recapFor, timesFor, todayStatus } from "@/lib/team/attendance";
import { kioskPunch } from "@/lib/team/kiosk";
import { assertPinStrength, hashPin, KIOSK_MAX_FAILS, lockedUntil, PIN_MAX_FAILS, verifyPin } from "@/lib/team/pin";
import { jktDate, jktInstant, jktTime } from "@/lib/team/time";
import type { Employee, TeamState } from "@/lib/team/types";
import type { DB } from "@/lib/types";
import { buildEmptyDB } from "@/lib/seed";

const H = 3600 * 1000;
const at = (date: string, hhmm: string, plus = 0) => Date.parse(jktInstant(date, hhmm, plus));

function employee(over: Partial<Employee> = {}): Employee {
  return { id: "e1", name: "Budi", position: "Staf", phone: "", payType: "daily", rate: 150000, overtimeRate: 20000, startDate: "2026-01-01", active: true, createdAt: "2026-01-01T00:00:00Z", ...over };
}
function team(emps: Employee[] = [employee()]): TeamState {
  return { employees: emps, attendance: [], payrollRuns: [], advances: [] };
}
const p = (now: number) => ({ now, source: "self" as const, by: "Tester" });

describe("Jakarta time helpers", () => {
  it("convert between instants and Jakarta wall clock regardless of server zone", () => {
    expect(jktInstant("2026-11-10", "08:00")).toBe("2026-11-10T01:00:00.000Z");
    expect(jktInstant("2026-11-10", "06:00", 1)).toBe("2026-11-10T23:00:00.000Z");
    expect(jktDate("2026-11-10T17:30:00Z")).toBe("2026-11-11");
    expect(jktTime("2026-11-10T17:30:00Z")).toBe("00:30");
  });
});

describe("clock in / out", () => {
  it("clock in, refuse a double clock-in, clock out, refuse a clock-out with no open shift", () => {
    const t = team();
    const e = clockIn(t, "e1", p(at("2026-11-10", "07:55")));
    expect(e).toMatchObject({ date: "2026-11-10", kind: "work", clockOut: null, source: "self" });
    expect(() => clockIn(t, "e1", p(at("2026-11-10", "08:05")))).toThrow(/sudah absen masuk pukul 07:55/);
    clockOut(t, "e1", p(at("2026-11-10", "16:00")));
    expect(t.attendance[0].clockOut).toBe(jktInstant("2026-11-10", "16:00"));
    expect(() => clockOut(t, "e1", p(at("2026-11-10", "16:05")))).toThrow(/belum absen masuk/);
    // A second shift the same day (split shift) is allowed after clocking out.
    clockIn(t, "e1", p(at("2026-11-10", "18:00")));
    expect(t.attendance).toHaveLength(2);
  });

  it("forgotten clock-out: after maxShiftHours the old shift is flagged and a new clock-in is allowed", () => {
    const t = team();
    clockIn(t, "e1", p(at("2026-11-10", "08:00")));
    const next = at("2026-11-11", "08:02");
    // The old shift is too old to close.
    expect(() => clockOut(t, "e1", p(next))).toThrow(/lebih dari 16 jam lalu/);
    expect(currentShift(t, "e1", next)).toBeNull();
    clockIn(t, "e1", p(next));
    expect(t.attendance).toHaveLength(2);
    const r = recapFor(t, t.employees[0], "2026-11", at("2026-11-11", "12:00"));
    expect(r.daysPresent).toBe(2);
    expect(r.forgotten).toBe(1);
    expect(r.workedMinutes).toBe(0); // forgotten shift: 0 hours, today's still open
    expect(todayStatus(t, t.employees[0], at("2026-11-11", "12:00")).state).toBe("in");
  });

  it("overnight shift: 22:00 to 06:00 is one day of 8 hours on the start date, not late against a 22:00 shift", () => {
    const t = team([employee({ shiftStart: "22:00", payType: "hourly" })]);
    clockIn(t, "e1", p(at("2026-11-10", "22:00")));
    // Still the same shift after midnight.
    expect(todayStatus(t, t.employees[0], at("2026-11-11", "02:00")).state).toBe("in");
    clockOut(t, "e1", p(at("2026-11-10", "06:00", 1)));
    const r = recapFor(t, t.employees[0], "2026-11", at("2026-11-11", "12:00"));
    expect(r.days).toEqual([expect.objectContaining({ date: "2026-11-10", minutes: 480, overtime: 0, late: 0 })]);
    expect(r.lateCount).toBe(0);
  });

  it("a day marked as leave refuses a clock-in", () => {
    const t = team();
    addEntry(t, { employeeId: "e1", date: "2026-11-10", kind: "sakit" }, "Owner", at("2026-11-10", "07:00"));
    expect(() => clockIn(t, "e1", p(at("2026-11-10", "08:00")))).toThrow(/tercatat sakit/);
    expect(() => addEntry(t, { employeeId: "e1", date: "2026-11-10", kind: "cuti" }, "Owner", at("2026-11-10", "09:00"))).toThrow(/sudah tercatat sakit/);
  });

  it("inactive or unknown employees cannot clock in", () => {
    const t = team([employee({ active: false })]);
    expect(() => clockIn(t, "e1", p(Date.now()))).toThrow(/tidak aktif/);
    expect(() => clockIn(t, "nope", p(Date.now()))).toThrow(/tidak ditemukan/);
  });

  it("punch toggles in and out", () => {
    const t = team();
    expect(punch(t, "e1", p(at("2026-11-10", "08:00"))).kind).toBe("in");
    expect(punch(t, "e1", p(at("2026-11-10", "16:00"))).kind).toBe("out");
  });
});

describe("lateness and overtime", () => {
  it("late only after the grace period, on the 24-hour circle", () => {
    expect(lateMinutes(jktInstant("2026-11-10", "08:05"), "08:00", 10)).toBe(0);
    expect(lateMinutes(jktInstant("2026-11-10", "08:11"), "08:00", 10)).toBe(11);
    expect(lateMinutes(jktInstant("2026-11-10", "07:30"), "08:00", 10)).toBe(0);
    expect(lateMinutes(jktInstant("2026-11-10", "00:20"), "22:00", 10)).toBe(140);
    expect(lateMinutes(jktInstant("2026-11-10", "21:40"), "22:00", 0)).toBe(0);
  });

  it("recap: days, hours, late arrivals against the configured start, overtime beyond shift hours, leave", () => {
    const t = team();
    t.settings = { shiftStart: "09:00", shiftHours: 8, lateGraceMinutes: 5 };
    const day = (d: string, i: string, o: string) => {
      clockIn(t, "e1", p(at(d, i)));
      clockOut(t, "e1", p(at(d, o)));
    };
    day("2026-11-02", "08:55", "17:00"); // 8h05, overtime 5 min
    day("2026-11-03", "09:20", "19:30"); // late 20, 10h10 → overtime 130
    day("2026-11-04", "09:04", "13:00"); // within grace
    clockIn(t, "e1", p(at("2026-11-04", "14:00"))); // split shift, same day
    clockOut(t, "e1", p(at("2026-11-04", "18:30")));
    addEntry(t, { employeeId: "e1", date: "2026-11-05", kind: "cuti" }, "Owner", at("2026-11-05", "07:00"));
    addEntry(t, { employeeId: "e1", date: "2026-11-06", kind: "izin" }, "Owner", at("2026-11-06", "07:00"));
    const r = recapFor(t, t.employees[0], "2026-11", at("2026-11-07", "12:00"));
    expect(r.daysPresent).toBe(3);
    expect(r.workedMinutes).toBe(485 + 610 + 236 + 270);
    expect(r.overtimeMinutes).toBe(5 + 130 + (506 - 480));
    expect(r.lateCount).toBe(1);
    expect(r.lateMinutes).toBe(20);
    expect(r.leave).toEqual({ cuti: 1, sakit: 0, izin: 1 });
    expect(r.leaveDays).toBe(2);
    // Other months are not counted.
    expect(recapFor(t, t.employees[0], "2026-10", Date.now()).daysPresent).toBe(0);
  });
});

describe("Owner/Admin corrections", () => {
  it("add a missed shift (overnight times), correct it with a reason, and delete, all audited", () => {
    const t = team();
    expect(timesFor("2026-11-10", "22:00", "06:00")).toEqual({ clockIn: jktInstant("2026-11-10", "22:00"), clockOut: jktInstant("2026-11-10", "06:00", 1) });
    const now = at("2026-11-12", "12:00");
    const e = addEntry(t, { employeeId: "e1", date: "2026-11-10", kind: "work", timeIn: "08:00", timeOut: "16:00", note: "Lupa absen" }, "Admin", now);
    expect(e.source).toBe("admin");
    expect(() => correctEntry(t, e.id, { timeIn: "08:00", timeOut: "17:00", reason: "" }, "Owner", now)).toThrow(/alasan/);
    correctEntry(t, e.id, { timeIn: "08:30", timeOut: "17:00", reason: "Sesuai CCTV" }, "Owner", now);
    expect(e.clockIn).toBe(jktInstant("2026-11-10", "08:30"));
    expect(e.edits).toEqual([expect.objectContaining({ by: "Owner", reason: "Sesuai CCTV", before: expect.objectContaining({ clockIn: jktInstant("2026-11-10", "08:00") }) })]);
    expect(() => addEntry(t, { employeeId: "e1", date: "2026-11-10", kind: "work", timeIn: "09:00", timeOut: "10:00" }, "Admin", now)).toThrow(/bertabrakan/);
    deleteEntry(t, e.id, "Salah orang", "Owner");
    expect(t.attendance).toHaveLength(0);
    expect(t.audit!.map((a) => a.action)).toEqual(["Tambah absen", "Koreksi absen", "Hapus absen"]);
    expect(t.audit![1].detail).toMatch(/08:00–16:00 → 08:30–17:00/);
  });

  it("refuses future times and absurd durations", () => {
    const t = team();
    const now = at("2026-11-10", "09:00");
    expect(() => addEntry(t, { employeeId: "e1", date: "2026-11-10", kind: "work", timeIn: "10:00" }, "Admin", now)).toThrow(/belum terjadi/);
    expect(() => timesFor("2026-11-10", "08:00", "07:59")).toThrow(/terlalu panjang/);
  });
});

describe("kiosk PIN", () => {
  it("stores a salted, tenant-bound hash and never the PIN", () => {
    const h1 = hashPin("482913", "t1", "e1");
    const h2 = hashPin("482913", "t1", "e1");
    expect(h1).not.toContain("482913");
    expect(h1).not.toBe(h2);
    expect(verifyPin("482913", h1, "t1", "e1")).toBe(true);
    expect(verifyPin("482914", h1, "t1", "e1")).toBe(false);
    expect(verifyPin("482913", h1, "t2", "e1")).toBe(false);
    expect(verifyPin("482913", h1, "t1", "e2")).toBe(false);
    expect(verifyPin("abcd", h1, "t1", "e1")).toBe(false);
    expect(() => hashPin("12", "t1", "e1")).toThrow(/4 sampai 6/);
  });

  it("refuses trivial PINs", () => {
    expect(() => assertPinStrength("1111")).toThrow(/sama semua/);
    expect(() => assertPinStrength("1234")).toThrow(/berurutan/);
    expect(() => assertPinStrength("9876")).toThrow(/berurutan/);
    expect(() => assertPinStrength("12a4")).toThrow(/4 sampai 6/);
    expect(() => assertPinStrength("2580")).not.toThrow();
  });

  function kioskDb(): DB {
    const db = buildEmptyDB();
    db.team = team([employee({ pinHash: hashPin("2580", "t1", "e1") }), employee({ id: "e2", name: "Sari", pinHash: hashPin("1357", "t1", "e2") })]);
    return db;
  }

  it("clocks in and out with the right PIN", () => {
    const db = kioskDb();
    const r1 = kioskPunch(db, "t1", "e1", "2580", "Tablet", at("2026-11-10", "07:58"));
    expect(r1).toMatchObject({ ok: true, kind: "in", message: "Budi masuk pukul 07:58" });
    expect(db.team!.attendance[0].source).toBe("kiosk");
    expect(kioskPunch(db, "t1", "e1", "2580", "Tablet", at("2026-11-10", "16:01"))).toMatchObject({ ok: true, kind: "out" });
    expect(kioskPunch(db, "t1", "e1", "2580", "Tablet", at("2026-11-10", "16:01"), )).toMatchObject({ ok: true, kind: "in" });
  });

  it("locks an employee after 5 wrong PINs for 15 minutes, then opens again; a success resets the count", () => {
    const db = kioskDb();
    const t0 = at("2026-11-10", "07:00");
    expect(kioskPunch(db, "t1", "e1", "0000", "Tablet", t0)).toMatchObject({ ok: false, message: expect.stringMatching(/Sisa 4/) });
    expect(kioskPunch(db, "t1", "e1", "2580", "Tablet", t0 + 1000).ok).toBe(true); // reset
    for (let i = 0; i < PIN_MAX_FAILS - 1; i++) kioskPunch(db, "t1", "e1", "9999", "Tablet", t0 + 2000 + i);
    const last = kioskPunch(db, "t1", "e1", "9999", "Tablet", t0 + 3000);
    expect(last.message).toMatch(/dikunci sampai pukul 07:15/);
    // Even the right PIN is refused while locked; another employee is not affected.
    expect(kioskPunch(db, "t1", "e1", "2580", "Tablet", t0 + 60_000)).toMatchObject({ ok: false, message: expect.stringMatching(/Terlalu banyak PIN salah/) });
    expect(kioskPunch(db, "t1", "e2", "1357", "Tablet", t0 + 60_000).ok).toBe(true);
    expect(lockedUntil(db.team!, "e1", t0 + 16 * 60_000)).toBeNull();
    expect(kioskPunch(db, "t1", "e1", "2580", "Tablet", t0 + 16 * 60_000).ok).toBe(true);
  });

  it("locks the whole kiosk after 20 wrong PINs across employees", () => {
    const db = kioskDb();
    db.team!.employees.push(...Array.from({ length: 6 }, (_, i) => employee({ id: `x${i}`, name: `X${i}`, pinHash: hashPin("4826", "t1", `x${i}`) })));
    const t0 = at("2026-11-10", "07:00");
    let n = 0;
    for (const e of db.team!.employees.filter((x) => x.id.startsWith("x"))) for (let i = 0; i < 4 && n < KIOSK_MAX_FAILS; i++, n++) kioskPunch(db, "t1", e.id, "1111", "Tablet", t0 + n);
    expect(n).toBe(KIOSK_MAX_FAILS);
    expect(kioskPunch(db, "t1", "e2", "1357", "Tablet", t0 + 100)).toMatchObject({ ok: false, message: expect.stringMatching(/Terlalu banyak/) });
    expect(kioskPunch(db, "t1", "e2", "1357", "Tablet", t0 + 16 * 60_000).ok).toBe(true);
  });

  it("explains a missing PIN and an unknown employee", () => {
    const db = kioskDb();
    delete db.team!.employees[0].pinHash;
    expect(kioskPunch(db, "t1", "e1", "2580", "Tablet", Date.now()).message).toMatch(/belum punya PIN/);
    expect(kioskPunch(db, "t1", "zz", "2580", "Tablet", Date.now()).ok).toBe(false);
  });

  it("double clock-in is impossible from the kiosk too: the second punch clocks out", () => {
    const db = kioskDb();
    const t0 = at("2026-11-10", "08:00");
    kioskPunch(db, "t1", "e1", "2580", "Tablet", t0);
    expect(kioskPunch(db, "t1", "e1", "2580", "Tablet", t0 + 2 * H).kind).toBe("out");
    expect(db.team!.attendance).toHaveLength(1);
  });
});
