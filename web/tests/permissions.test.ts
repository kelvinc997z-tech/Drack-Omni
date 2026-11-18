import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { can, canSeePath, normalizeRole, PERMISSIONS, ROLE_PERMISSIONS, type Role } from "@/lib/auth/roles";
import { freshApp, type App } from "./helpers";

const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => cache);
const jar = vi.hoisted(() => {
  const store = new Map<string, string>();
  return { store, api: { get: (k: string) => (store.has(k) ? { name: k, value: store.get(k)! } : undefined) } };
});
vi.mock("next/headers", () => ({ cookies: async () => jar.api, headers: async () => new Headers() }));

const form = (entries: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.append(k, v);
  return f;
};

describe("permission matrix", () => {
  it("Owner has everything, Admin everything but users", () => {
    for (const p of PERMISSIONS) {
      expect(can("owner", p)).toBe(true);
      expect(can("admin", p)).toBe(p !== "users.manage");
    }
  });

  it.each<[Role, string[], string[]]>([
    ["gudang", ["orders.view", "orders.process", "inventory.adjust", "returns.manage", "products.view"], ["finance.view", "finance.manage", "users.manage", "settings.manage", "stores.manage", "reports.view", "products.edit", "pos.use"]],
    ["cs", ["orders.view", "orders.note", "returns.view", "inventory.view", "pos.use"], ["inventory.adjust", "orders.process", "returns.manage", "finance.view", "users.manage", "settings.manage", "products.edit"]],
  ])("%s", (role, yes, no) => {
    for (const p of yes) expect(can(role, p as never), p).toBe(true);
    for (const p of no) expect(can(role, p as never), p).toBe(false);
  });

  it("every role's set only holds known permissions", () => {
    for (const set of Object.values(ROLE_PERMISSIONS)) for (const p of set) expect(PERMISSIONS).toContain(p);
  });

  it("maps pages to permissions for nav and guards", () => {
    expect(canSeePath("gudang", "/finance/payouts")).toBe(false);
    expect(canSeePath("gudang", "/inventory")).toBe(true);
    expect(canSeePath("cs", "/pos")).toBe(true);
    expect(canSeePath("cs", "/users")).toBe(false);
    expect(canSeePath("admin", "/users")).toBe(false);
    expect(canSeePath("owner", "/users")).toBe(true);
    expect(canSeePath("cs", "/dashboard")).toBe(true);
    expect(canSeePath(null, "/dashboard")).toBe(false);
  });

  it("missing or unknown roles default to Owner (backward compatible)", () => {
    expect(normalizeRole(undefined)).toBe("owner");
    expect(normalizeRole("superuser")).toBe("owner");
    expect(normalizeRole("cs")).toBe("cs");
  });
});

describe("server-side enforcement", () => {
  let app: App;
  let usersFile: string;
  let actions: typeof import("@/app/actions");
  let finance: typeof import("@/app/finance-actions");
  let userActions: typeof import("@/app/user-actions");
  let pos: typeof import("@/app/pos-actions");

  const users = [
    { id: "u_owner", email: "owner@toko.id", name: "Owner", role: "owner" },
    { id: "u_gudang", email: "gudang@toko.id", name: "Gudang", role: "gudang" },
    { id: "u_cs", email: "cs@toko.id", name: "CS", role: "cs" },
    { id: "u_admin", email: "admin@toko.id", name: "Admin", role: "admin" },
    { id: "u_off", email: "off@toko.id", name: "Off", role: "admin", active: false },
  ];

  async function signIn(id: string, tokenRole?: Role) {
    const u = users.find((x) => x.id === id)!;
    const { encrypt } = await import("@/lib/auth/session");
    jar.store.set("session", await encrypt({ userId: u.id, email: u.email, name: u.name, role: tokenRole ?? (u.role as Role) }));
  }

  beforeEach(async () => {
    cache.revalidatePath.mockReset();
    jar.store.clear();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omni-perm-"));
    usersFile = path.join(dir, "users.json");
    fs.writeFileSync(usersFile, JSON.stringify(users.map((u) => ({ ...u, passwordHash: "x", createdAt: "2026-01-01" }))));
    app = await freshApp({ USERS_FILE: usersFile });
    actions = await import("@/app/actions");
    finance = await import("@/app/finance-actions");
    userActions = await import("@/app/user-actions");
    pos = await import("@/app/pos-actions");
  });

  const forbidden: [string, Role | "off", () => Promise<unknown>][] = [
    ["gudang: save settings", "gudang", () => actions.saveSettingsAction(null, form({ stockPushPercent: "50", lowStockThreshold: "5", defaultWarehouseId: "wh_jkt" }))],
    ["gudang: reset demo", "gudang", () => actions.resetDemoAction()],
    ["gudang: add store", "gudang", () => actions.addStoreAction(null, form({ channel: "shopee", name: "X" }))],
    ["gudang: record expense", "gudang", () => finance.addExpenseAction(null, form({ date: "2026-11-01", category: "sewa", amount: "1000" }))],
    ["gudang: edit product", "gudang", () => actions.saveProductAction(null, form({ sku: "NEW-1", name: "x", isNew: "1", cost: "1", price: "1", weightGram: "1" }))],
    ["cs: adjust stock", "cs", () => actions.adjustStockAction(null, form({ sku: "TAS-TOTE-CNV", warehouseId: "wh_jkt", mode: "in", qty: "5" }))],
    ["cs: process orders", "cs", () => actions.bulkOrderAction(null, form({ ids: app.db().orders.find((o) => o.status === "to_process")!.id, op: "cancel" }))],
    ["cs: pull payouts", "cs", () => finance.pullPayoutsAction()],
    ["admin: create user", "admin", () => userActions.createUserAction(null, form({ email: "new@toko.id", name: "N", role: "cs", password: "0123456789" }))],
    ["gudang: POS sale", "gudang", () => pos.posCheckoutAction(null, form({ warehouseId: "wh_jkt", lines: JSON.stringify([{ sku: "TAS-TOTE-CNV", qty: 1 }]), payment: "qris" }))],
    ["deactivated admin: adjust stock", "off", () => actions.adjustStockAction(null, form({ sku: "TAS-TOTE-CNV", warehouseId: "wh_jkt", mode: "in", qty: "5" }))],
  ];

  it.each(forbidden)("%s -> {ok:false}, nothing persisted", async (_, role, fn) => {
    await signIn(role === "off" ? "u_off" : `u_${role}`);
    const before = JSON.stringify(app.db());
    const usersBefore = fs.readFileSync(usersFile, "utf8");
    const r = (await fn()) as { ok: boolean; message: string };
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(role === "off" ? /dinonaktifkan/ : /Akses ditolak/);
    expect(JSON.stringify(app.db())).toBe(before);
    expect(fs.readFileSync(usersFile, "utf8")).toBe(usersBefore);
    expect(cache.revalidatePath).not.toHaveBeenCalled();
  });

  it("allowed roles go through", async () => {
    await signIn("u_gudang");
    expect(await actions.adjustStockAction(null, form({ sku: "TAS-TOTE-CNV", warehouseId: "wh_jkt", mode: "in", qty: "5" }))).toMatchObject({ ok: true });
    await signIn("u_cs");
    expect(await pos.posCheckoutAction(null, form({ warehouseId: "wh_jkt", lines: JSON.stringify([{ sku: "TAS-TOTE-CNV", qty: 1 }]), payment: "qris" }))).toMatchObject({ ok: true });
    await signIn("u_admin");
    expect(await finance.addExpenseAction(null, form({ date: "2026-11-01", category: "sewa", amount: "150.000", note: "Sewa" }))).toMatchObject({ ok: true });
    expect(app.db().expenses!.at(-1)).toMatchObject({ amount: 150000, createdBy: "Admin" });
  });

  it("the live role in the user store wins over a stale role in the cookie", async () => {
    await signIn("u_cs", "owner");
    const r = await actions.saveSettingsAction(null, form({ stockPushPercent: "50", lowStockThreshold: "5", defaultWarehouseId: "wh_jkt" }));
    expect(r).toMatchObject({ ok: false });
    await signIn("u_owner", "cs");
    expect(await actions.saveSettingsAction(null, form({ stockPushPercent: "50", lowStockThreshold: "5", defaultWarehouseId: "wh_jkt" }))).toMatchObject({ ok: true });
  });

  it("sessions without a role (older cookies, tests) act as Owner", async () => {
    const { encrypt, decrypt } = await import("@/lib/auth/session");
    const token = await encrypt({ userId: "u_legacy", email: "l@toko.id", name: "L" });
    expect((await decrypt(token))?.role).toBe("owner");
    jar.store.set("session", token);
    expect(await finance.pullPayoutsAction()).toMatchObject({ ok: true });
  });
});

describe("manual order page access", () => {
  it("needs orders.process, so CS can view orders but not create manual ones", async () => {
    const { canSeePath, permissionForPath } = await import("@/lib/auth/roles");
    expect(permissionForPath("/orders/new")).toBe("orders.process");
    expect(permissionForPath("/orders/od_1")).toBe("orders.view");
    expect(canSeePath("cs", "/orders")).toBe(true);
    expect(canSeePath("cs", "/orders/new")).toBe(false);
    expect(canSeePath("gudang", "/orders/new")).toBe(true);
  });
});
