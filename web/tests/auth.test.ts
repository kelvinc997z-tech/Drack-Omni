import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

async function load(env: Record<string, string | undefined>, users?: unknown[]) {
  vi.resetModules();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omni-auth-"));
  const file = path.join(dir, "users.json");
  if (users) fs.writeFileSync(file, JSON.stringify(users));
  vi.stubEnv("USERS_FILE", file);
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v as string);
  return import("@/lib/auth/users");
}

beforeEach(() => {
  vi.stubEnv("ADMIN_EMAIL", "");
  vi.stubEnv("ADMIN_PASSWORD", "");
  vi.stubEnv("ALLOW_DEMO_LOGIN", "");
});

describe("authenticate", () => {
  it("demo account works in development when no users exist", async () => {
    const m = await load({ NODE_ENV: "development" });
    expect(m.demoLoginEnabled()).toBe(true);
    expect(m.authenticate("DEMO@drack.site ", "demo12345")?.id).toBe("demo");
    expect(m.authenticate("demo@drack.site", "wrong")).toBeNull();
  });

  it("demo account is off in production unless ALLOW_DEMO_LOGIN=1", async () => {
    expect((await load({ NODE_ENV: "production" })).authenticate("demo@drack.site", "demo12345")).toBeNull();
    expect((await load({ NODE_ENV: "production", ALLOW_DEMO_LOGIN: "1" })).authenticate("demo@drack.site", "demo12345")?.id).toBe("demo");
  });

  it("env admin logs in and disables the demo account", async () => {
    const m = await load({ NODE_ENV: "production", ALLOW_DEMO_LOGIN: "1", ADMIN_EMAIL: "Boss@Drack.site", ADMIN_PASSWORD: "super-secret-1" });
    expect(m.demoLoginEnabled()).toBe(false);
    expect(m.authenticate("demo@drack.site", "demo12345")).toBeNull();
    expect(m.authenticate("boss@drack.site", "super-secret-1")).toMatchObject({ id: "env-admin", email: "boss@drack.site" });
    expect(m.authenticate("boss@drack.site", "super-secret-2")).toBeNull();
  });

  it("rejects a too-short ADMIN_PASSWORD", async () => {
    const m = await load({ NODE_ENV: "production", ADMIN_EMAIL: "a@b.c", ADMIN_PASSWORD: "short" });
    expect(() => m.authenticate("a@b.c", "short")).toThrow(/minimal 10/);
  });

  it("file users authenticate with scrypt hashes", async () => {
    const { hashPassword } = await load({ NODE_ENV: "production" });
    const m = await load({ NODE_ENV: "production" }, [{ id: "u1", email: "kasir@toko.id", name: "Kasir", passwordHash: hashPassword("rahasia-panjang"), createdAt: "2026-01-01" }]);
    expect(m.demoLoginEnabled()).toBe(false);
    expect(m.authenticate("kasir@toko.id", "rahasia-panjang")).toEqual({ id: "u1", email: "kasir@toko.id", name: "Kasir", createdAt: "2026-01-01", tenantId: "t1" });
    expect(m.authenticate("kasir@toko.id", "salah")).toBeNull();
    expect(m.authenticate("orang@lain.id", "rahasia-panjang")).toBeNull();
  });
});
