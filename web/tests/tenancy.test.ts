import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { freshApp, oauthStateCookie, type App } from "./helpers";

// Tenancy: every business sees and changes only its own data, through every entry point.

const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => cache);

const req = vi.hoisted(() => {
  const store = new Map<string, string>();
  const hdrs = new Map<string, string>();
  return {
    store,
    hdrs,
    cookies: { get: (k: string) => (store.has(k) ? { name: k, value: store.get(k)! } : undefined), set: (k: string, v: string) => void store.set(k, v), delete: (k: string) => void store.delete(k) },
  };
});
vi.mock("next/headers", () => ({ cookies: async () => req.cookies, headers: async () => new Headers([...req.hdrs]) }));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), connection: async () => {} }));

const FALLBACK = Symbol.for("drack-omni.test-tenant");
const g = globalThis as Record<symbol, unknown>;
const fallbackOff = () => (g[FALLBACK] = undefined);

function form(data: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(data)) f.append(k, v);
  return f;
}

async function signIn(s: { userId: string; email: string; tenantId: string; role?: "owner" | "admin" | "gudang" | "cs" }) {
  const { encrypt } = await import("@/lib/auth/session");
  req.store.set("session", await encrypt({ name: s.userId, role: "owner", ...s }));
}

/** Legacy business (tenant #1, demo seed + one Owner without tenantId) and a registered business B. */
async function twoTenants(env: Record<string, string> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omni-tenancy-"));
  const app = await freshApp({ USERS_FILE: path.join(dir, "users.json"), ...env });
  const users = await import("@/lib/auth/users");
  users.saveUsers([{ id: "u_a", email: "a@toko.id", name: "A", passwordHash: users.hashPassword("password-a-123"), createdAt: "2026-01-01", role: "owner" }]);
  const signup = await import("@/lib/auth/signup");
  const b = await signup.completeRegistration({ email: "b@toko.id", name: "Bima", businessName: "Toko Bima", password: "password-b-123" });
  fallbackOff();
  const tenant = await import("@/lib/tenant");
  const asA = <T,>(fn: () => T) => tenant.withTenant("t1", fn);
  const asB = <T,>(fn: () => T) => tenant.withTenant(b.tenant.id, fn);
  return { app, users, b, B: b.tenant.id, asA, asB, dir };
}

let app: App;
beforeEach(() => {
  req.store.clear();
  req.hdrs.clear();
  cache.revalidatePath.mockReset();
});
afterEach(() => {
  g[FALLBACK] = "t1";
});

describe("tenant context", () => {
  it("readDB/writeDB fail closed outside a tenant instead of falling back to some tenant's data", async () => {
    app = await freshApp();
    fallbackOff();
    expect(() => app.dbm.readDB()).toThrow(/konteks tenant/);
    expect(() => app.dbm.writeDB(() => undefined)).toThrow(/konteks tenant/);
  });

  it("rejects malformed tenant ids (they become D1 keys and file names)", async () => {
    const { withTenant, tenantDocKey } = await import("@/lib/tenant");
    expect(() => withTenant("../etc", () => 1)).toThrow(/tidak valid/);
    expect(() => tenantDocKey("A B")).toThrow(/tidak valid/);
    expect(tenantDocKey("t1")).toBe("db");
    expect(tenantDocKey("bx1")).toBe("db:bx1");
  });
});

describe("isolation between two businesses", () => {
  it("a registered business starts empty, in its own file, with default settings", async () => {
    const { app, b, asA, asB } = await twoTenants();
    const dbB = asB(() => app.dbm.readDB());
    expect(dbB.orders).toEqual([]);
    expect(dbB.stores).toEqual([]);
    expect(dbB.products).toEqual([]);
    expect(dbB.settings).toMatchObject({ businessName: "Toko Bima", stockPushPercent: 100, defaultWarehouseId: "wh_utama" });
    expect(dbB.warehouses.map((w) => w.id)).toEqual(["wh_utama"]);
    expect(asA(() => app.dbm.readDB()).orders.length).toBeGreaterThan(0);
    const dbm = await import("@/lib/db");
    expect(dbm.tenantDataFile(b.tenant.id)).toBe(path.join(path.dirname(app.file), "tenants", `${b.tenant.id}.json`));
    expect(fs.existsSync(dbm.tenantDataFile(b.tenant.id))).toBe(true);
  });

  it("getDB returns the session's tenant only: B cannot see A's orders, stores or products", async () => {
    const { app, b, B, asA } = await twoTenants();
    const { getDB } = await import("@/lib/data");
    await signIn({ userId: b.user.id, email: "b@toko.id", tenantId: B });
    const seenByB = await getDB();
    expect(seenByB.orders).toEqual([]);
    expect(seenByB.stores).toEqual([]);
    expect(seenByB.products).toEqual([]);
    await signIn({ userId: "u_a", email: "a@toko.id", tenantId: "t1" });
    const seenByA = await getDB();
    expect(seenByA.orders.length).toBe(asA(() => app.dbm.readDB()).orders.length);
  });

  it("actions write to the session's tenant and cannot reach the other tenant's records by id", async () => {
    const { app, b, B, asA, asB } = await twoTenants();
    const actions = await import("@/app/actions");
    const aOrder = asA(() => app.dbm.readDB().orders[0]);
    const aSnapshot = JSON.stringify(asA(() => app.dbm.readDB()));

    await signIn({ userId: b.user.id, email: "b@toko.id", tenantId: B });
    expect(await actions.saveProductAction(null, form({ sku: "B-ONLY-1", name: "Produk B", category: "", cost: "1000", price: "2000", weightGram: "100", emoji: "", isNew: "1" }))).toMatchObject({ ok: true });
    // A's order and store ids mean nothing in B (the actions find nothing to change).
    await actions.setOrderWarehouseAction(null, form({ id: aOrder.id, warehouseId: "wh_utama" }));
    await actions.toggleAutoSyncAction(null, form({ storeId: "st_shopee_1", on: "0" }));
    await actions.removeStoreAction(null, form({ storeId: "st_shopee_1" }));
    expect(await actions.mapListingAction(null, form({ listingId: "ls_1", sku: "B-ONLY-1" }))).toMatchObject({ ok: false });

    expect(asB(() => app.dbm.readDB()).products.map((p) => p.sku)).toEqual(["B-ONLY-1"]);
    expect(asA(() => app.dbm.readDB()).products.some((p) => p.sku === "B-ONLY-1")).toBe(false);
    expect(JSON.stringify(asA(() => app.dbm.readDB()))).toBe(aSnapshot);
  });

  it("guarded actions (finance, users) are scoped too", async () => {
    const { app, b, B, asA } = await twoTenants();
    const finance = await import("@/app/finance-actions");
    await signIn({ userId: b.user.id, email: "b@toko.id", tenantId: B });
    const before = asA(() => app.dbm.readDB().expenses?.length ?? 0);
    expect(await finance.addExpenseAction(null, form({ date: "2026-11-01", category: "lainnya", amount: "5000", note: "B" }))).toMatchObject({ ok: true });
    expect(asA(() => app.dbm.readDB().expenses?.length ?? 0)).toBe(before);
  });

  it("Owner pages list and change only their own tenant's users", async () => {
    const { b, B, asA, asB } = await twoTenants();
    const admin = await import("@/lib/auth/user-admin");
    const userActions = await import("@/app/user-actions");
    expect(asA(() => admin.listUsers()).map((u) => u.email)).toEqual(["a@toko.id"]);
    expect(asB(() => admin.listUsers()).map((u) => u.email)).toEqual(["b@toko.id"]);

    await signIn({ userId: b.user.id, email: "b@toko.id", tenantId: B });
    expect(await userActions.createUserAction(null, form({ email: "gudang@bima.id", name: "Gudang B", role: "gudang", password: "0123456789" }))).toMatchObject({ ok: true });
    expect(asB(() => admin.listUsers()).map((u) => u.email).sort()).toEqual(["b@toko.id", "gudang@bima.id"]);
    expect(asA(() => admin.listUsers()).map((u) => u.email)).toEqual(["a@toko.id"]);
    // B's Owner cannot demote or deactivate A's Owner by id.
    expect(await userActions.changeRoleAction(null, form({ id: "u_a", role: "cs" }))).toMatchObject({ ok: false, message: expect.stringMatching(/tidak ditemukan/) });
    expect(await userActions.setUserActiveAction(null, form({ id: "u_a", active: "0" }))).toMatchObject({ ok: false });
    expect(asA(() => admin.listUsers())[0]).toMatchObject({ role: "owner", active: true });
    // Emails stay unique across businesses (login is by email).
    expect(await userActions.createUserAction(null, form({ email: "a@toko.id", name: "X", role: "cs", password: "0123456789" }))).toMatchObject({ ok: false });
  });

  it("a session whose tenant does not match the account, or names an unknown tenant, has no access", async () => {
    const { b, B } = await twoTenants();
    const access = await import("@/lib/auth/access");
    expect(access.resolveRole({ userId: b.user.id, email: "b@toko.id", name: "B", role: "owner", tenantId: B })).toBe("owner");
    expect(access.resolveRole({ userId: b.user.id, email: "b@toko.id", name: "B", role: "owner", tenantId: "t1" })).toBeNull();
    expect(access.resolveRole({ userId: "u_a", email: "a@toko.id", name: "A", role: "owner", tenantId: B })).toBeNull();
    expect(access.resolveRole({ userId: "ghost", email: "g@x.id", name: "G", role: "owner", tenantId: "bnotreal" })).toBeNull();
    expect(access.resolveRole({ userId: "env-admin", email: "x@y.id", name: "E", role: "owner", tenantId: B })).toBeNull();
    expect(access.resolveRole({ userId: "demo", email: "demo@drack.site", name: "D", role: "owner", tenantId: "t1" })).toBeNull();
  });

  it("CSV exports contain only the session tenant's orders", async () => {
    const { b, B } = await twoTenants();
    const { GET } = await import("@/app/(app)/reports/export/route");
    await signIn({ userId: b.user.id, email: "b@toko.id", tenantId: B });
    const csv = await (await GET(new NextRequest("http://localhost/reports/export?from=2020-01-01&to=2030-01-01"))).text();
    expect(csv.trim().split("\n")).toHaveLength(1);
    await signIn({ userId: "u_a", email: "a@toko.id", tenantId: "t1" });
    const csvA = await (await GET(new NextRequest("http://localhost/reports/export?from=2020-01-01&to=2030-01-01"))).text();
    expect(csvA.trim().split("\n").length).toBeGreaterThan(1);
  });

  it("demo-data reset and wipe apply to the current tenant only", async () => {
    const { app, asA, asB } = await twoTenants();
    const erp = await import("@/lib/erp");
    asB(() => app.dbm.resetDB());
    expect(asB(() => app.dbm.readDB()).orders.length).toBeGreaterThan(0);
    asA(() => app.dbm.writeDB((db) => void (db.settings.lowStockThreshold = 3)));
    asB(() => erp.wipeDemoData());
    expect(asB(() => erp.hasDemoData(app.dbm.readDB()))).toBe(false);
    expect(asA(() => erp.hasDemoData(app.dbm.readDB()))).toBe(true);
    expect(asA(() => app.dbm.readDB()).settings.lowStockThreshold).toBe(3);
  });

  it("the demo account works in its own demo tenant, never in tenant #1", async () => {
    app = await freshApp({ USERS_FILE: path.join(fs.mkdtempSync(path.join(os.tmpdir(), "omni-demo-")), "users.json") });
    fallbackOff();
    const users = await import("@/lib/auth/users");
    expect(users.authenticate("demo@drack.site", "demo12345")).toMatchObject({ id: "demo", tenantId: "demo" });
    const { withTenant } = await import("@/lib/tenant");
    withTenant("demo", () => app.dbm.writeDB((db) => void (db.settings.lowStockThreshold = 1)));
    expect(withTenant("t1", () => app.dbm.readDB()).settings.lowStockThreshold).not.toBe(1);
    // A self-registered Owner does not switch the demo account off; a tenant #1 Owner does.
    const signup = await import("@/lib/auth/signup");
    g[FALLBACK] = "t1";
    await signup.completeRegistration({ email: "new@toko.id", name: "Nina", businessName: "Toko Nina", password: "password-n-123" });
    expect(users.demoLoginEnabled()).toBe(true);
    users.saveUsers([...users.loadUsers(), { id: "u_o", email: "o@toko.id", name: "O", passwordHash: "x", createdAt: "", role: "owner" }]);
    expect(users.demoLoginEnabled()).toBe(false);
  });

  it("the business name shows from the registry and the Owner can rename it (admins cannot)", async () => {
    const { b, B, asA, asB, app } = await twoTenants();
    const tenants = await import("@/lib/auth/tenants");
    expect(tenants.businessNameOf(B)).toBe("Toko Bima");
    expect(tenants.businessNameOf("t1")).toBe("Drack Omni");
    const actions = await import("@/app/actions");
    await signIn({ userId: b.user.id, email: "b@toko.id", tenantId: B });
    expect(await actions.renameBusinessAction(null, form({ businessName: "  Bima   Jaya " }))).toMatchObject({ ok: true });
    expect(tenants.businessNameOf(B)).toBe("Bima Jaya");
    expect(asB(() => app.dbm.readDB()).settings.businessName).toBe("Bima Jaya");
    expect(asA(() => app.dbm.readDB()).settings.businessName).toBeUndefined();
    expect(tenants.businessNameOf("t1")).toBe("Drack Omni");
    const admin = await import("@/lib/auth/user-admin");
    const staff = asB(() => admin.createUser({ email: "adm@bima.id", name: "Adm", role: "admin", password: "0123456789" }));
    await signIn({ userId: staff.id, email: staff.email, tenantId: B, role: "admin" });
    expect(await actions.renameBusinessAction(null, form({ businessName: "Hacked" }))).toMatchObject({ ok: false });
  });
});

describe("migration of the single-business data to tenant #1", () => {
  it("file backend: legacy db.json and users become tenant #1, named from settings, with nothing moved", async () => {
    app = await freshApp({ USERS_FILE: path.join(fs.mkdtempSync(path.join(os.tmpdir(), "omni-legacy-")), "users.json") });
    app.dbm.writeDB((db) => void (db.settings.businessName = "Toko Lama"));
    const users = await import("@/lib/auth/users");
    users.saveUsers([{ id: "u_old", email: "owner@lama.id", name: "Lama", passwordHash: users.hashPassword("password-lama-1"), createdAt: "2025-01-01" }]);
    const before = fs.readFileSync(app.file, "utf8");
    fallbackOff();
    const tenants = await import("@/lib/auth/tenants");
    expect(tenants.loadTenants()).toEqual([expect.objectContaining({ id: "t1", name: "Toko Lama" })]);
    const signedIn = users.authenticate("owner@lama.id", "password-lama-1");
    expect(signedIn).toMatchObject({ id: "u_old", tenantId: "t1" });
    await signIn({ userId: "u_old", email: "owner@lama.id", tenantId: signedIn!.tenantId });
    const { getDB } = await import("@/lib/data");
    expect(JSON.stringify(await getDB())).toBe(before);
    expect(fs.readFileSync(app.file, "utf8")).toBe(before);
    // Cookies from before tenancy (no tenantId) belong to tenant #1.
    const { decrypt } = await import("@/lib/auth/session");
    const { SignJWT } = await import("jose");
    const { authSecret } = await import("@/lib/auth/secret");
    const old = await new SignJWT({ userId: "u_old", email: "owner@lama.id", name: "Lama" }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("1h").sign(authSecret());
    expect((await decrypt(old))?.tenantId).toBe("t1");
  });

  it("the env admin (ADMIN_EMAIL) stays Owner of tenant #1", async () => {
    app = await freshApp({ ADMIN_EMAIL: "boss@drack.online", ADMIN_PASSWORD: "admin-password-1" });
    const users = await import("@/lib/auth/users");
    expect(users.authenticate("boss@drack.online", "admin-password-1")).toMatchObject({ id: "env-admin", tenantId: "t1" });
    const access = await import("@/lib/auth/access");
    expect(access.resolveRole({ userId: "env-admin", email: "boss@drack.online", name: "Admin", role: "owner", tenantId: "t1" })).toBe("owner");
  });

  it("D1: the existing `db` and `users` rows become tenant #1 on first load, idempotently, without rewriting them", async () => {
    vi.resetModules();
    vi.stubEnv("MARKETPLACE_MODE", "demo");
    const sql = new DatabaseSync(":memory:");
    for (const f of ["0001_documents.sql", "0002_tenancy_auth_codes.sql"]) sql.exec(fs.readFileSync(path.join(__dirname, "..", "migrations", f), "utf8"));
    const d1 = sqliteD1(sql);
    const { d1Store, encodeDoc } = await import("@/lib/store/d1");
    const { buildSeed } = await import("@/lib/seed");
    const legacy = buildSeed();
    legacy.settings.businessName = "Toko Produksi";
    legacy.stores[0].accessToken = "enc:v1:x:y";
    const legacyUsers = [{ id: "u1", email: "owner@prod.id", name: "Owner", passwordHash: "scrypt$00$00", createdAt: "2025-01-01" }];
    sql.prepare("INSERT INTO documents (key, version, data, updated_at) VALUES ('db', 7, ?, 'x'), ('users', 3, ?, 'x')").run(await encodeDoc(legacy), await encodeDoc(legacyUsers));
    const rawBefore = sql.prepare("SELECT key, version, hex(data) AS h FROM documents ORDER BY key").all();

    const snap = await import("@/lib/store/snapshot");
    snap.setRemoteStoreForTests(d1Store(d1));
    fallbackOff();
    const { withTenant } = await import("@/lib/tenant");
    const dbm = await import("@/lib/db");
    const tenants = await import("@/lib/auth/tenants");
    const users = await import("@/lib/auth/users");
    for (let i = 0; i < 2; i++) {
      const r = await snap.withScope(() =>
        withTenant("t1", async () => {
          await snap.loadSnapshot();
          return { tenants: tenants.loadTenants(), orders: dbm.readDB().orders.length, user: users.loadUsers()[0] };
        }),
      );
      expect(r.tenants).toEqual([expect.objectContaining({ id: "t1", name: "Toko Produksi", liveStores: true })]);
      expect(r.orders).toBe(legacy.orders.length);
      expect(users.userTenant(r.user)).toBe("t1");
    }
    const rows = sql.prepare("SELECT key, version FROM documents ORDER BY key").all();
    expect(rows).toEqual([{ key: "db", version: 7 }, { key: "tenants", version: 1 }, { key: "users", version: 3 }]);
    expect(sql.prepare("SELECT key, version, hex(data) AS h FROM documents WHERE key <> 'tenants' ORDER BY key").all()).toEqual(rawBefore);
    snap.setRemoteStoreForTests(undefined);
  });

  it("D1: registration creates the tenant document and saves account + registry together", async () => {
    vi.resetModules();
    vi.stubEnv("MARKETPLACE_MODE", "demo");
    const sql = new DatabaseSync(":memory:");
    sql.exec(fs.readFileSync(path.join(__dirname, "..", "migrations", "0001_documents.sql"), "utf8"));
    const { d1Store } = await import("@/lib/store/d1");
    const snap = await import("@/lib/store/snapshot");
    snap.setRemoteStoreForTests(d1Store(sqliteD1(sql)));
    fallbackOff();
    const signup = await import("@/lib/auth/signup");
    const r = await snap.withScope(() => signup.completeRegistration({ email: "c@toko.id", name: "Citra", businessName: "Toko Citra", password: "password-c-123" }));
    const keys = (sql.prepare("SELECT key FROM documents ORDER BY key").all() as { key: string }[]).map((x) => x.key);
    expect(keys).toEqual(expect.arrayContaining(["users", "tenants", `db:${r.tenant.id}`]));
    const { withTenant } = await import("@/lib/tenant");
    const dbm = await import("@/lib/db");
    const tenants = await import("@/lib/auth/tenants");
    const out = await snap.withScope(() =>
      withTenant(r.tenant.id, async () => {
        await snap.loadSnapshot();
        return { db: dbm.readDB(), tenants: tenants.loadTenants() };
      }),
    );
    expect(out.db.orders).toEqual([]);
    expect(out.db.settings.businessName).toBe("Toko Citra");
    expect(out.tenants.map((t) => t.id)).toEqual(["t1", r.tenant.id]);
    // A second registration with the same email is refused and leaves the registry alone.
    await expect(snap.withScope(() => signup.completeRegistration({ email: "c@toko.id", name: "C2", businessName: "Toko Lain", password: "password-c-456" }))).rejects.toThrow(/sudah terdaftar/);
    const after = await snap.withScope(async () => {
      await snap.loadSnapshot(["tenants"]);
      return tenants.loadTenants().length;
    });
    expect(after).toBe(2);
    snap.setRemoteStoreForTests(undefined);
  });
});

describe("cron sync over tenants", () => {
  it("tenantsForRun: only tenants with live stores in live mode, a bounded round-robin window", async () => {
    app = await freshApp();
    const { tenantsForRun } = await import("@/lib/erp");
    const ts = ["a", "b", "c", "d", "e"].map((id) => ({ id, name: id, createdAt: "", liveStores: id !== "c" }));
    expect(tenantsForRun(ts, 10, 0, true)).toEqual(["a", "b", "d", "e"]);
    expect(tenantsForRun(ts, 10, 0, false)).toEqual(["a", "b", "c", "d", "e"]);
    expect(tenantsForRun(ts, 2, 0, true)).toEqual(["a", "b"]);
    expect(tenantsForRun(ts, 2, 1, true)).toEqual(["d", "e"]);
    expect(tenantsForRun(ts, 2, 2, true)).toEqual(["a", "b"]);
    // Every tenant is visited within ceil(n / perRun) runs.
    const seen = new Set([0, 1, 2].flatMap((slot) => tenantsForRun(ts, 3, slot, true)));
    expect([...seen].sort()).toEqual(["a", "b", "d", "e"]);
  });

  it("runs each tenant in its own context: simulated orders land in the tenant whose store they belong to", async () => {
    const { app, b, B, asA, asB } = await twoTenants();
    asB(() => app.erp.addDemoStore({ channel: "shopee", name: "Toko B Shopee" }));
    asB(() =>
      app.dbm.writeDB((db) => {
        db.products.push({ sku: "B-SKU", name: "B", category: "x", cost: 1, price: 50000, weightGram: 1, emoji: "", createdAt: "" });
        db.stock.push({ sku: "B-SKU", warehouseId: "wh_utama", onHand: 100, reserved: 0 });
        db.listings.push({ id: "ls_b", storeId: db.stores[0].id, sku: "B-SKU", externalItemId: "1", title: "B", price: 50000, stock: 100, status: "active", lastSyncedAt: null });
      }),
    );
    vi.spyOn(Math, "random").mockReturnValue(0.01);
    const aBefore = asA(() => app.dbm.readDB().orders.length);
    const r = await app.erp.runSyncAllTenants();
    expect(r.tenants).toBe(2);
    expect(r.results.map((x) => x.tenant).sort()).toEqual([B, "t1"].sort());
    const ordersB = asB(() => app.dbm.readDB().orders);
    const storeB = asB(() => app.dbm.readDB().stores[0].id);
    expect(ordersB.every((o) => o.storeId === storeB)).toBe(true);
    expect(asA(() => app.dbm.readDB().orders.filter((o) => o.storeId === storeB))).toEqual([]);
    expect(asA(() => app.dbm.readDB().orders.length)).toBeGreaterThanOrEqual(aBefore);
    void b;
  });

  it("live mode: visits only flagged tenants, at most SYNC_TENANTS_PER_RUN, and unflags a tenant without live stores", async () => {
    const { B, asB } = await twoTenants({ MARKETPLACE_MODE: "live", SYNC_TENANTS_PER_RUN: "1" });
    const tenants = await import("@/lib/auth/tenants");
    const erp = await import("@/lib/erp");
    // t1's legacy registry has no live stores (demo seed); B gets the flag but has no store with a token.
    asB(() => tenants.setTenantLiveStores(B, true));
    const r = await erp.runSyncAllTenants();
    expect(r).toMatchObject({ tenants: 1, candidates: 1 });
    expect(r.results[0].tenant).toBe(B);
    expect(tenants.loadTenants().find((t) => t.id === B)?.liveStores).toBeUndefined();
    expect((await erp.runSyncAllTenants()).tenants).toBe(0);
  });

  it("the cron route reports per-tenant results", async () => {
    await twoTenants({ CRON_SECRET: "s3cret" });
    const { GET } = await import("@/app/api/cron/sync/route");
    const res = await GET(new NextRequest("http://localhost/api/cron/sync", { headers: { authorization: "Bearer s3cret" } }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, tenants: 2, failed: 0 });
  });
});

describe("marketplace OAuth binds the store to the right tenant", () => {
  const LIVE = { MARKETPLACE_MODE: "live", SHOPEE_PARTNER_ID: "1", SHOPEE_PARTNER_KEY: "k", TIKTOK_APP_KEY: "a", TIKTOK_APP_SECRET: "s", TIKTOK_SERVICE_ID: "svc" };
  const ctx = (channel: string) => ({ params: Promise.resolve({ channel }) });
  const tiktok = () =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string | URL) => {
        const url = new URL(String(u));
        if (url.pathname === "/api/v2/token/get") return Response.json({ code: 0, message: "", data: { access_token: "AT", refresh_token: "RT", access_token_expire_in: Math.floor(Date.now() / 1000) + 3600 } });
        if (url.pathname.includes("shops")) return Response.json({ code: 0, message: "", data: { shops: [{ cipher: "SHOP_B", name: "Toko B TikTok" }] } });
        return Response.json({ code: 0, message: "", data: { products: [], total_count: 0 } });
      }),
    );

  it("the start route signs the state with the session's tenant and user", async () => {
    const { b, B } = await twoTenants(LIVE);
    await signIn({ userId: b.user.id, email: "b@toko.id", tenantId: B });
    const start = await import("@/app/api/auth/[channel]/route");
    expect((await start.GET(new NextRequest("http://localhost/api/auth/tiktok"), ctx("tiktok"))).status).toBe(302);
    const { readOAuthState } = await import("@/lib/auth/oauth-state");
    expect(await readOAuthState(req.store.get("oauth_state"))).toMatchObject({ tenantId: B, userId: b.user.id });
  });

  it("the callback adds the store to the session's tenant only and flags it for the cron", async () => {
    const { app, b, B, asA, asB } = await twoTenants(LIVE);
    tiktok();
    await signIn({ userId: b.user.id, email: "b@toko.id", tenantId: B });
    req.store.set("oauth_state", await oauthStateCookie("st1", b.user.id, B));
    const cb = await import("@/app/api/auth/[channel]/callback/route");
    const res = await cb.GET(new NextRequest("http://localhost/api/auth/tiktok/callback?code=c&state=st1"), ctx("tiktok"));
    expect(res.status).toBe(302);
    expect(asB(() => app.dbm.readDB()).stores.map((s) => s.externalShopId)).toEqual(["SHOP_B"]);
    expect(asA(() => app.dbm.readDB()).stores.some((s) => s.externalShopId === "SHOP_B")).toBe(false);
    const tenants = await import("@/lib/auth/tenants");
    expect(tenants.loadTenants().find((t) => t.id === B)?.liveStores).toBe(true);
  });

  it("a state issued to another tenant or user is rejected and nothing is stored", async () => {
    const { app, b, B, asA, asB } = await twoTenants(LIVE);
    tiktok();
    const cb = await import("@/app/api/auth/[channel]/callback/route");
    // Flow started by A's Owner, finished in B's session (e.g. a link planted for B).
    await signIn({ userId: b.user.id, email: "b@toko.id", tenantId: B });
    req.store.set("oauth_state", await oauthStateCookie("st2", "u_a", "t1"));
    expect((await cb.GET(new NextRequest("http://localhost/api/auth/tiktok/callback?code=c&state=st2"), ctx("tiktok"))).status).toBe(400);
    // Same tenant, different user.
    req.store.set("oauth_state", await oauthStateCookie("st3", "someone-else", B));
    expect((await cb.GET(new NextRequest("http://localhost/api/auth/tiktok/callback?code=c&state=st3"), ctx("tiktok"))).status).toBe(400);
    // An unsigned (old-style) state cookie.
    req.store.set("oauth_state", "st4");
    expect((await cb.GET(new NextRequest("http://localhost/api/auth/tiktok/callback?code=c&state=st4"), ctx("tiktok"))).status).toBe(400);
    expect(asB(() => app.dbm.readDB()).stores).toEqual([]);
    expect(asA(() => app.dbm.readDB()).stores.some((s) => s.externalShopId === "SHOP_B")).toBe(false);
  });
});

/** A D1 binding over node:sqlite (same shape as in d1-snapshot.test.ts). */
function sqliteD1(sql: DatabaseSync) {
  type St = import("@/lib/store/d1").D1StatementLike & { exec(): void };
  const statement = (text: string, values: unknown[] = []): St => ({
    bind: (...v: unknown[]) => statement(text, v),
    all: async <T,>() => ({ results: sql.prepare(text).all(...(values as never[])) as T[] }),
    run: async () => sql.prepare(text).run(...(values as never[])),
    exec: () => void sql.prepare(text).run(...(values as never[])),
  });
  return {
    prepare: (text: string) => statement(text),
    async batch(stmts: import("@/lib/store/d1").D1StatementLike[]) {
      sql.exec("BEGIN");
      try {
        for (const s of stmts) (s as St).exec();
        sql.exec("COMMIT");
      } catch (e) {
        sql.exec("ROLLBACK");
        throw e;
      }
      return [];
    },
  };
}
