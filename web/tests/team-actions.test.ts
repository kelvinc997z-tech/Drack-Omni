import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { can, canSeePath, type Role } from "@/lib/auth/roles";
import { freshApp, type App } from "./helpers";

const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => cache);
const jar = vi.hoisted(() => {
  const store = new Map<string, string>();
  return { store, api: { get: (k: string) => (store.has(k) ? { name: k, value: store.get(k)! } : undefined) } };
});
vi.mock("next/headers", () => ({ cookies: async () => jar.api, headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));

const FALLBACK = Symbol.for("drack-omni.test-tenant");
const g = globalThis as Record<symbol, unknown>;
const form = (entries: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.append(k, v);
  return f;
};
const users = [
  { id: "u_owner", email: "owner@toko.id", name: "Owner", role: "owner" },
  { id: "u_admin", email: "admin@toko.id", name: "Admin", role: "admin" },
  { id: "u_gudang", email: "gudang@toko.id", name: "Gudang", role: "gudang" },
  { id: "u_cs", email: "cs@toko.id", name: "CS", role: "cs" },
];
async function signIn(id: string) {
  const u = users.find((x) => x.id === id)!;
  const { encrypt } = await import("@/lib/auth/session");
  jar.store.set("session", await encrypt({ userId: u.id, email: u.email, name: u.name, role: u.role as Role, tenantId: "t1" }));
}

const empForm = (over: Record<string, string> = {}) => form({ name: "Wawan", position: "Staf gudang", phone: "0812-1111-2222", payType: "daily", rate: "150.000", overtimeRate: "20.000", bankName: "BCA", bankAccount: "1234567890", startDate: "2026-11-01", shiftStart: "", ...over });

describe("team permissions", () => {
  it("Owner/Admin manage the team; Gudang/CS only their own attendance and the kiosk", () => {
    for (const r of ["owner", "admin"] as Role[]) expect(can(r, "team.manage")).toBe(true);
    for (const r of ["gudang", "cs"] as Role[]) {
      expect(can(r, "team.manage")).toBe(false);
      expect(can(r, "team.attendance")).toBe(true);
      expect(canSeePath(r, "/team")).toBe(false);
      expect(canSeePath(r, "/team/payroll")).toBe(false);
      expect(canSeePath(r, "/team/payroll/pay_seed_1/slip/emp_rina")).toBe(false);
      expect(canSeePath(r, "/team/attendance")).toBe(true);
      expect(canSeePath(r, "/kiosk")).toBe(true);
    }
    expect(canSeePath("admin", "/team/payroll")).toBe(true);
  });
});

describe("team actions", () => {
  let app: App;
  let team: typeof import("@/app/team-actions");
  beforeEach(async () => {
    jar.store.clear();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omni-team-"));
    const usersFile = path.join(dir, "users.json");
    fs.writeFileSync(usersFile, JSON.stringify(users.map((u) => ({ ...u, passwordHash: "x", createdAt: "2026-01-01" }))));
    app = await freshApp({ USERS_FILE: usersFile });
    team = await import("@/app/team-actions");
  });
  afterEach(() => {
    g[FALLBACK] = "t1";
  });

  it("Gudang and CS cannot add employees, see payroll actions, correct attendance or set PINs", async () => {
    for (const id of ["u_gudang", "u_cs"]) {
      await signIn(id);
      expect(await team.saveEmployeeAction(null, empForm())).toMatchObject({ ok: false, message: expect.stringMatching(/Akses ditolak/) });
      expect(await team.createRunAction(null, form({ period: "2026-10" }))).toMatchObject({ ok: false });
      expect(await team.runStepAction(null, form({ id: "pay_seed_1", op: "approve" }))).toMatchObject({ ok: false });
      expect(await team.setPinAction(null, form({ id: "emp_rina", pin: "4826", pin2: "4826" }))).toMatchObject({ ok: false });
      expect(await team.addEntryAction(null, form({ employeeId: "emp_rina", date: "2026-11-02", kind: "cuti" }))).toMatchObject({ ok: false });
      expect(await team.addAdvanceAction(null, form({ employeeId: "emp_rina", date: "2026-11-02", amount: "1000", note: "" }))).toMatchObject({ ok: false });
    }
    expect(app.db().team!.payrollRuns[0].status).toBe("draft");
  });

  it("Admin adds an employee with a PIN linked to a login; that user clocks in and out themselves", async () => {
    await signIn("u_admin");
    expect(await team.saveEmployeeAction(null, empForm({ userId: "u_gudang", pin: "4826" }))).toMatchObject({ ok: true });
    const e = app.db().team!.employees.find((x) => x.name === "Wawan")!;
    expect(e).toMatchObject({ rate: 150_000, overtimeRate: 20_000, userId: "u_gudang", active: true });
    expect(e.pinHash).toMatch(/^scrypt\$/);
    expect(JSON.stringify(app.db().team)).not.toContain('"4826"');
    // A user from nowhere cannot be linked.
    expect(await team.saveEmployeeAction(null, empForm({ name: "Lain", userId: "u_nobody" }))).toMatchObject({ ok: false, message: expect.stringMatching(/tidak ditemukan/) });

    await signIn("u_gudang");
    expect(await team.selfClockAction(null, form({ op: "in" }))).toMatchObject({ ok: true, message: expect.stringMatching(/Absen masuk pukul/) });
    expect(await team.selfClockAction(null, form({ op: "in" }))).toMatchObject({ ok: false, message: expect.stringMatching(/sudah absen masuk/) });
    expect(await team.selfClockAction(null, form({ op: "out" }))).toMatchObject({ ok: true });
    expect(app.db().team!.attendance.filter((a) => a.employeeId === e.id)).toEqual([expect.objectContaining({ source: "self", createdBy: "Gudang" })]);

    await signIn("u_cs");
    expect(await team.selfClockAction(null, form({ op: "in" }))).toMatchObject({ ok: false, message: expect.stringMatching(/belum ditautkan/) });
  });

  it("kiosk: any signed-in role, wrong PINs are saved (rate limit), the right PIN punches", async () => {
    await signIn("u_cs");
    const r = await team.kioskPunchAction("emp_siti", "0000");
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/PIN salah. Sisa 4/) });
    expect(app.db().team!.kiosk!.fails.emp_siti.count).toBe(1);
    const ok = await team.kioskPunchAction("emp_siti", "2468"); // demo PIN
    expect(ok.ok).toBe(true);
    expect(app.db().team!.kiosk!.fails.emp_siti).toBeUndefined();
    jar.store.clear();
    expect(await team.kioskPunchAction("emp_siti", "2468")).toMatchObject({ ok: false });
  });

  it("corrections are audited with the Admin's name; payroll goes draft → approved → paid into expenses", async () => {
    await signIn("u_admin");
    const entry = app.db().team!.attendance.find((a) => a.employeeId === "emp_rina" && a.kind === "work" && a.clockOut)!;
    expect(await team.correctEntryAction(null, form({ id: entry.id, timeIn: "08:00", timeOut: "17:00", reason: "Mesin absen mati" }))).toMatchObject({ ok: true });
    expect(app.db().team!.audit!.at(-1)).toMatchObject({ by: "Admin", action: "Koreksi absen" });

    const run = app.db().team!.payrollRuns[0];
    expect(await team.addPayLineAction(null, form({ id: run.id, employeeId: "emp_siti", kind: "tunjangan", label: "Transport", amount: "100.000" }))).toMatchObject({ ok: true });
    expect(await team.runStepAction(null, form({ id: run.id, op: "pay", paidDate: "2026-12-01" }))).toMatchObject({ ok: false, message: expect.stringMatching(/Setujui/) });
    expect(await team.runStepAction(null, form({ id: run.id, op: "approve" }))).toMatchObject({ ok: true });
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    // The seed has a manual salary expense: paying warns first.
    const dupMonth = app.db().expenses!.some((e) => e.category === "gaji" && !e.payrollRunId && (e.date.slice(0, 7) === run.period || e.date.slice(0, 7) === today.slice(0, 7)));
    const first = await team.runStepAction(null, form({ id: run.id, op: "pay", paidDate: today }));
    if (dupMonth) {
      expect(first).toMatchObject({ ok: false, message: expect.stringMatching(/dua kali/) });
      expect(await team.runStepAction(null, form({ id: run.id, op: "pay", paidDate: today, confirmDuplicates: "1" }))).toMatchObject({ ok: true });
    } else expect(first).toMatchObject({ ok: true });
    const paid = app.db().team!.payrollRuns[0];
    expect(paid.status).toBe("paid");
    expect(app.db().expenses!.filter((e) => e.payrollRunId === paid.id)).toHaveLength(1);
  });

  it("tenant isolation: another business sees no employees and cannot touch tenant #1's records by id", async () => {
    const before = JSON.stringify(app.db().team);
    const signup = await import("@/lib/auth/signup");
    const b = await signup.completeRegistration({ email: "b@toko.id", name: "Bima", businessName: "Toko Bima", password: "password-b-123" });
    g[FALLBACK] = undefined;
    const { encrypt } = await import("@/lib/auth/session");
    jar.store.set("session", await encrypt({ userId: b.user.id, email: "b@toko.id", name: "Bima", role: "owner", tenantId: b.tenant.id }));
    expect(await team.kioskPunchAction("emp_rina", "2468")).toMatchObject({ ok: false, message: expect.stringMatching(/tidak ditemukan/) });
    expect(await team.runStepAction(null, form({ id: "pay_seed_1", op: "approve" }))).toMatchObject({ ok: false });
    expect(await team.setPinAction(null, form({ id: "emp_rina", pin: "4826", pin2: "4826" }))).toMatchObject({ ok: false });
    expect(await team.saveEmployeeAction(null, empForm({ name: "Karyawan B" }))).toMatchObject({ ok: true });
    const tenant = await import("@/lib/tenant");
    expect(tenant.withTenant(b.tenant.id, () => app.dbm.readDB().team!.employees.map((e) => e.name))).toEqual(["Karyawan B"]);
    expect(JSON.stringify(tenant.withTenant("t1", () => app.dbm.readDB().team))).toBe(before);
    // The PIN hash is bound to the tenant: tenant #1's demo hash does not verify in another tenant.
    const { verifyPin } = await import("@/lib/team/pin");
    const rina = JSON.parse(before).employees.find((e: { id: string }) => e.id === "emp_rina");
    expect(verifyPin("2468", rina.pinHash, "t1", "emp_rina")).toBe(true);
    expect(verifyPin("2468", rina.pinHash, b.tenant.id, "emp_rina")).toBe(false);
  });
});
