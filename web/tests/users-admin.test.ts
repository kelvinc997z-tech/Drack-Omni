import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

async function load(env: Record<string, string> = {}) {
  vi.resetModules();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omni-users-"));
  const file = path.join(dir, "users.json");
  vi.stubEnv("USERS_FILE", file);
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const admin = await import("@/lib/auth/user-admin");
  const users = await import("@/lib/auth/users");
  const access = await import("@/lib/auth/access");
  return { admin, users, access, file };
}

beforeEach(() => {
  vi.stubEnv("ADMIN_EMAIL", "");
  vi.stubEnv("ADMIN_PASSWORD", "");
  vi.stubEnv("ALLOW_DEMO_LOGIN", "");
  vi.stubEnv("NODE_ENV", "development");
});

describe("user management", () => {
  it("creates a user with a scrypt hash who can log in with the new role", async () => {
    const { admin, users, file } = await load();
    const u = admin.createUser({ email: " Gudang@Toko.ID ", name: "Staf Gudang", role: "gudang", password: "rahasia-123" });
    expect(u).toMatchObject({ email: "gudang@toko.id", role: "gudang" });
    const stored = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(stored[0].passwordHash).toMatch(/^scrypt\$/);
    expect(JSON.stringify(stored)).not.toContain("rahasia-123");
    expect(users.authenticate("gudang@toko.id", "rahasia-123")).toMatchObject({ id: u.id });
    expect(admin.listUsers()[0]).toMatchObject({ role: "gudang", active: true });
  });

  it.each([
    [{ email: "bukan-email", name: "A", role: "cs", password: "0123456789" }, /email/],
    [{ email: "a@b.id", name: " ", role: "cs", password: "0123456789" }, /Nama/],
    [{ email: "a@b.id", name: "A", role: "root", password: "0123456789" }, /Peran/],
    [{ email: "a@b.id", name: "A", role: "cs", password: "short" }, /minimal 10/],
    [{ email: "demo@drack.site", name: "A", role: "cs", password: "0123456789" }, /bawaan/],
  ])("rejects invalid input %#", async (input, msg) => {
    const { admin, file } = await load();
    expect(() => admin.createUser(input)).toThrow(msg);
    expect(fs.existsSync(file)).toBe(false);
  });

  it("rejects duplicate emails", async () => {
    const { admin } = await load();
    admin.createUser({ email: "a@b.id", name: "A", role: "cs", password: "0123456789" });
    expect(() => admin.createUser({ email: "A@b.id", name: "B", role: "admin", password: "0123456789" })).toThrow(/sudah terdaftar/);
  });

  it("changes role and deactivates; deactivated users cannot log in and lose access at once", async () => {
    const { admin, users, access } = await load();
    const u = admin.createUser({ email: "cs@toko.id", name: "CS", role: "cs", password: "0123456789" });
    admin.changeUserRole(u.id, "admin", "demo");
    expect(admin.listUsers()[0].role).toBe("admin");
    const session = { userId: u.id, email: u.email, name: u.name, role: "cs" as const, tenantId: "t1" };
    expect(access.resolveRole(session)).toBe("admin");

    admin.setUserActive(u.id, false, "demo");
    expect(users.authenticate("cs@toko.id", "0123456789")).toBeNull();
    expect(access.resolveRole(session)).toBeNull();

    admin.setUserActive(u.id, true, "demo");
    expect(users.authenticate("cs@toko.id", "0123456789")).toMatchObject({ id: u.id });
  });

  it("blocks changing your own role or status, and unknown users", async () => {
    const { admin } = await load();
    const u = admin.createUser({ email: "o@toko.id", name: "O", role: "owner", password: "0123456789" });
    expect(() => admin.changeUserRole(u.id, "cs", u.id)).toThrow(/akun sendiri/);
    expect(() => admin.setUserActive(u.id, false, u.id)).toThrow(/akun sendiri/);
    expect(() => admin.changeUserRole("nope", "cs", u.id)).toThrow(/tidak ditemukan/);
    expect(() => admin.changeUserRole(u.id, "boss", "demo")).toThrow(/Peran/);
  });

  it("demo login stays on while only staff exist, and turns off once an active Owner exists", async () => {
    const { admin, users } = await load();
    admin.createUser({ email: "cs@toko.id", name: "CS", role: "cs", password: "0123456789" });
    expect(users.demoLoginEnabled()).toBe(true);
    expect(users.authenticate("demo@drack.site", "demo12345")?.id).toBe("demo");
    expect(users.authenticate("cs@toko.id", "0123456789")).not.toBeNull();
    const o = admin.createUser({ email: "boss@toko.id", name: "Boss", role: "owner", password: "0123456789" });
    expect(users.demoLoginEnabled()).toBe(false);
    expect(users.authenticate("demo@drack.site", "demo12345")).toBeNull();
    admin.setUserActive(o.id, false, "env-admin");
    expect(users.demoLoginEnabled()).toBe(true);
  });

  it("env admin and demo account are Owners while enabled", async () => {
    const { access } = await load({ ADMIN_EMAIL: "boss@toko.id", ADMIN_PASSWORD: "super-secret-1" });
    expect(access.resolveRole({ userId: "env-admin", email: "boss@toko.id", name: "Admin", role: "cs", tenantId: "t1" })).toBe("owner");
    const demo = await load({ ADMIN_EMAIL: "", ADMIN_PASSWORD: "" });
    expect(demo.access.resolveRole({ userId: "demo", email: "demo@drack.site", name: "Demo", role: "cs", tenantId: "demo" })).toBe("owner");
  });

  it("old demo / env-admin cookies lose access once those accounts are switched off", async () => {
    const demo = { userId: "demo", email: "demo@drack.site", name: "Demo", role: "owner" as const, tenantId: "demo" };
    // A real Owner exists: the public demo password must not keep working through an old cookie.
    const { admin, access } = await load();
    admin.createUser({ email: "boss@toko.id", name: "Boss", role: "owner", password: "0123456789" });
    expect(access.resolveRole(demo)).toBeNull();
    // Env admin configured: demo is off as well.
    const withEnv = await load({ ADMIN_EMAIL: "boss@toko.id", ADMIN_PASSWORD: "super-secret-1" });
    expect(withEnv.access.resolveRole(demo)).toBeNull();
    // ADMIN_EMAIL changed or removed: the old env-admin cookie stops working.
    expect(withEnv.access.resolveRole({ userId: "env-admin", email: "old@toko.id", name: "Admin", role: "owner", tenantId: "t1" })).toBeNull();
    vi.stubEnv("ADMIN_EMAIL", "");
    expect(withEnv.access.resolveRole({ userId: "env-admin", email: "boss@toko.id", name: "Admin", role: "owner", tenantId: "t1" })).toBeNull();
  });
});
