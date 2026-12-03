import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { can, canSeePath, type Role } from "@/lib/auth/roles";
import { salesList } from "@/lib/sales/store";
import { freshApp, type App } from "./helpers";

const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => cache);
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`REDIRECT ${url}`); } }));
const jar = vi.hoisted(() => {
  const store = new Map<string, string>();
  return { store, api: { get: (k: string) => (store.has(k) ? { name: k, value: store.get(k)! } : undefined) } };
});
vi.mock("next/headers", () => ({ cookies: async () => jar.api, headers: async () => new Headers() }));

const form = (entries: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return f;
};

describe("sales permission matrix", () => {
  it("Owner/Admin everything; CS customers, quotes, repairs; Gudang repair parts only", () => {
    for (const p of ["customers.view", "customers.manage", "quotes.manage", "repairs.manage", "repairs.parts"] as const) expect(can("cs", p), p).toBe(true);
    for (const p of ["tax.view", "receivables.manage", "invoices.manage", "sales.config", "price.override"] as const) expect(can("cs", p), p).toBe(false);
    expect(can("gudang", "repairs.parts")).toBe(true);
    expect(can("gudang", "repairs.view")).toBe(true);
    for (const p of ["repairs.manage", "customers.view", "quotes.manage", "tax.view", "receivables.manage"] as const) expect(can("gudang", p), p).toBe(false);
    for (const p of ["tax.view", "receivables.manage", "price.override", "sales.config"] as const) expect(can("admin", p)).toBe(true);
  });

  it.each<[Role, string, boolean]>([
    ["cs", "/customers", true],
    ["cs", "/sales/quotes/new", true],
    ["cs", "/sales/tax", false],
    ["cs", "/sales/receivables", false],
    ["cs", "/sales/invoices", false],
    ["cs", "/repairs", true],
    ["gudang", "/repairs/x", true],
    ["gudang", "/customers", false],
    ["gudang", "/sales/quotes", false],
    ["admin", "/sales/tax", true],
  ])("%s %s -> %s", (role, p, ok) => expect(canSeePath(role, p)).toBe(ok));
});

describe("sales actions enforce permissions", () => {
  let app: App;
  let act: typeof import("@/app/sales-actions");
  const users = [
    { id: "u_owner", email: "owner@toko.id", name: "Owner", role: "owner" },
    { id: "u_gudang", email: "gudang@toko.id", name: "Gudang", role: "gudang" },
    { id: "u_cs", email: "cs@toko.id", name: "CS", role: "cs" },
  ];
  async function signIn(id: string) {
    const u = users.find((x) => x.id === id)!;
    const { encrypt } = await import("@/lib/auth/session");
    jar.store.set("session", await encrypt({ userId: u.id, email: u.email, name: u.name, role: u.role as Role }));
  }
  beforeEach(async () => {
    cache.revalidatePath.mockReset();
    jar.store.clear();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omni-sales-perm-"));
    const usersFile = path.join(dir, "users.json");
    fs.writeFileSync(usersFile, JSON.stringify(users.map((u) => ({ ...u, passwordHash: "x", createdAt: "2026-01-01" }))));
    app = await freshApp({ USERS_FILE: usersFile });
    act = await import("@/app/sales-actions");
  });

  const forbidden: [string, Role, () => Promise<unknown>][] = [
    ["cs: record payment", "cs", () => act.recordPaymentAction(null, form({ id: "iv_seed_1", amount: "1000", date: "2026-12-01", method: "transfer", kind: "dp" }))],
    ["cs: save tax settings", "cs", () => act.saveTaxAction(null, form({ pkp: "1", npwp: "0123456789012345", rate: "11" }))],
    ["cs: create invoice", "cs", () => act.createInvoiceAction(null, form({ orderId: "od_quote_1", line: "0", "qty:0": "1" }))],
    ["cs: save voucher", "cs", () => act.saveVoucherAction(null, form({ code: "NEW10", kind: "percent", value: "10" }))],
    ["gudang: create customer", "gudang", () => act.createCustomerAction(null, form({ name: "X" }))],
    ["gudang: change repair status", "gudang", () => act.setRepairStatusAction(null, form({ id: "sv_seed_2", status: "diagnosis" }))],
    ["gudang: create quote", "gudang", () => act.createQuoteAction(null, form({ customerId: "cu_ratna", sku: "TAS-TOTE-CNV", qty: "1", warehouseId: "wh_jkt" }))],
  ];

  it.each(forbidden)("%s -> {ok:false}, nothing persisted", async (_, role, fn) => {
    await signIn(`u_${role}`);
    const before = JSON.stringify(app.db());
    const r = (await fn()) as { ok: boolean; message: string };
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/Akses ditolak/) });
    expect(JSON.stringify(app.db())).toBe(before);
  });

  it("CS creates a quote (pricelist price, typed price ignored); Gudang adds repair parts; Owner records a payment", async () => {
    await signIn("u_cs");
    await expect(act.createQuoteAction(null, form({ customerId: "cu_ratna", sku: ["HIJ-VOAL-MOCCA"], qty: ["2"], price: ["1000"], warehouseId: "wh_jkt" }))).rejects.toThrow(/REDIRECT \/sales\/quotes\//);
    const q = salesList(app.db(), "quotes").at(-1)!;
    expect(q.lines[0]).toMatchObject({ sku: "HIJ-VOAL-MOCCA", price: 38000, qty: 2 });
    expect(q.createdBy).toBe("CS");
    await signIn("u_gudang");
    expect(await act.addRepairPartAction(null, form({ id: "sv_seed_2", sku: "SPR-BAT-SR626", qty: "1" }))).toMatchObject({ ok: true });
    await signIn("u_owner");
    expect(await act.recordPaymentAction(null, form({ id: "iv_seed_1", amount: "100.000", date: "2026-12-01", method: "transfer", kind: "installment" }))).toMatchObject({ ok: true });
    expect(salesList(app.db(), "invoices").find((i) => i.id === "iv_seed_1")!.payments.at(-1)).toMatchObject({ amount: 100000, createdBy: "Owner" });
  });

  it("cart preview is read-only and needs a selling role", async () => {
    await signIn("u_cs");
    const before = JSON.stringify(app.db());
    const r = await act.previewCartAction({ phone: "0812-3456-7781", lines: [{ sku: "HIJ-VOAL-MOCCA", qty: 12 }] });
    expect(r).toMatchObject({ ok: true, customer: { id: "cu_ratna" }, cart: { itemsGross: 12 * 34000 } });
    expect(JSON.stringify(app.db())).toBe(before);
    await signIn("u_gudang");
    // Gudang has orders.process (manual orders), so the preview is allowed there too.
    expect(await act.previewCartAction({ lines: [{ sku: "TAS-TOTE-CNV", qty: 1 }] })).toMatchObject({ ok: true });
  });
});
