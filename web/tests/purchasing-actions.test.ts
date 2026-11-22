import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canSeePath, type Role } from "@/lib/auth/roles";
import { freshApp, type App } from "./helpers";

// Supplier, price-list, send and payment actions: roles, tenant scoping, CSV export.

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

const form = (entries: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) for (const x of [v].flat()) f.append(k, x);
  return f;
};

const users = [
  { id: "u_owner", email: "owner@toko.id", name: "Owner", role: "owner" },
  { id: "u_admin", email: "admin@toko.id", name: "Admin", role: "admin" },
  { id: "u_gudang", email: "gudang@toko.id", name: "Gudang", role: "gudang" },
  { id: "u_cs", email: "cs@toko.id", name: "CS", role: "cs" },
];

async function signIn(id: string, tenantId = "t1") {
  const u = users.find((x) => x.id === id) ?? { id, email: `${id}@toko.id`, name: id, role: "owner" };
  const { encrypt } = await import("@/lib/auth/session");
  jar.store.set("session", await encrypt({ userId: u.id, email: u.email, name: u.name, role: u.role as Role, tenantId }));
}

let app: App;
let inv: typeof import("@/app/inventory-actions");
let fin: typeof import("@/app/finance-actions");
let usersFile: string;

beforeEach(async () => {
  cache.revalidatePath.mockReset();
  jar.store.clear();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omni-purch-"));
  usersFile = path.join(dir, "users.json");
  fs.writeFileSync(usersFile, JSON.stringify(users.map((u) => ({ ...u, passwordHash: "x", createdAt: "2026-01-01" }))));
  app = await freshApp({ USERS_FILE: usersFile });
  inv = await import("@/app/inventory-actions");
  fin = await import("@/app/finance-actions");
});
afterEach(() => {
  g[FALLBACK] = "t1";
});

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
const payForm = (poId: string, amount: string, extra: Record<string, string> = {}) => form({ poId, date: today(), amount, method: "transfer", reference: "TRF-1", note: "", ...extra });

describe("payments to suppliers", () => {
  it("record a DP, then a full payment; overpayment needs confirmation", async () => {
    await signIn("u_admin");
    const po = app.db().purchaseOrders!.find((p) => p.id === "po_seed_3")!; // ordered, 24 × 140.000
    expect(await fin.recordSupplierPaymentAction(null, payForm(po.id, "1.000.000", { note: "DP" }))).toMatchObject({ ok: true });
    expect(await fin.recordSupplierPaymentAction(null, payForm(po.id, "2400000"))).toMatchObject({ ok: false, message: expect.stringMatching(/melebihi total PO/) });
    expect(await fin.recordSupplierPaymentAction(null, payForm(po.id, "2360000"))).toMatchObject({ ok: true });
    const saved = app.db().purchaseOrders!.find((p) => p.id === po.id)!.payments!;
    expect(saved.map((p) => [p.amount, p.createdBy])).toEqual([[1000000, "Admin"], [2360000, "Admin"]]);
    expect(await fin.recordSupplierPaymentAction(null, payForm(po.id, "1"))).toMatchObject({ ok: false });
    expect(await fin.recordSupplierPaymentAction(null, payForm(po.id, "1", { confirmOverpay: "1" }))).toMatchObject({ ok: true });
    const extra = app.db().purchaseOrders!.find((p) => p.id === po.id)!.payments!.at(-1)!;
    expect(await fin.deleteSupplierPaymentAction(null, form({ poId: po.id, paymentId: extra.id }))).toMatchObject({ ok: true });
    expect(app.db().purchaseOrders!.find((p) => p.id === po.id)!.payments).toHaveLength(2);
  });

  it("cancelled PO with a DP: payments refused, refund recorded", async () => {
    await signIn("u_owner");
    expect(await fin.recordSupplierPaymentAction(null, payForm("po_seed_3", "500000"))).toMatchObject({ ok: true });
    expect(await inv.poStatusAction(null, form({ id: "po_seed_3", op: "cancel" }))).toMatchObject({ ok: true });
    expect(await fin.recordSupplierPaymentAction(null, payForm("po_seed_3", "100"))).toMatchObject({ ok: false, message: expect.stringMatching(/dibatalkan/) });
    expect(await fin.recordSupplierPaymentAction(null, payForm("po_seed_3", "500000", { kind: "refund" }))).toMatchObject({ ok: true });
    const { poPayable } = await import("@/lib/inventory/payables");
    const db = app.db();
    expect(poPayable(db, db.purchaseOrders!.find((p) => p.id === "po_seed_3")!)).toMatchObject({ refundDue: 0, paid: 0 });
  });

  it.each(["u_gudang", "u_cs"])("%s cannot record or delete payments, change the basis, or set bank details", async (id) => {
    await signIn(id);
    const before = JSON.stringify(app.db());
    for (const r of [
      await fin.recordSupplierPaymentAction(null, payForm("po_seed_3", "1000")),
      await fin.deleteSupplierPaymentAction(null, form({ poId: "po_seed_1", paymentId: "pay_seed_1" })),
      await fin.setPayableBasisAction(null, form({ basis: "ordered" })),
    ]) expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/Akses ditolak/) });
    expect(JSON.stringify(app.db())).toBe(before);
    expect(canSeePath(id === "u_gudang" ? "gudang" : "cs", "/finance/payables")).toBe(false);
  });

  it("Gudang can edit a supplier, but bank fields from the form are ignored; Admin can set them", async () => {
    const base = { id: "sup_aksesori", name: "UD Rupa Aksesori", contact: "Koh Hendra", phone: "0813-8800-2290", email: "", leadTimeDays: "4", note: "", paymentTermsDays: "14", bankName: "BANK PALSU", bankAccount: "999999999", bankHolder: "Penipu" };
    await signIn("u_gudang");
    expect(await inv.saveSupplierAction(null, form(base))).toMatchObject({ ok: true });
    const s = () => app.db().suppliers!.find((x) => x.id === "sup_aksesori")!;
    expect(s()).toMatchObject({ bankName: "BCA", bankAccount: "5270111222" });
    expect(s().skus.length).toBeGreaterThan(0); // the form without SKU checkboxes keeps them
    await signIn("u_admin");
    expect(await inv.saveSupplierAction(null, form({ ...base, bankName: "Mandiri" }))).toMatchObject({ ok: true });
    expect(s()).toMatchObject({ bankName: "Mandiri", bankAccount: "999999999" });
    expect(await inv.saveSupplierAction(null, form({ ...base, npwp: "123" }))).toMatchObject({ ok: false, message: expect.stringMatching(/NPWP/) });
    expect(await inv.saveSupplierAction(null, form({ ...base, whatsapp: "021-555-0192" }))).toMatchObject({ ok: false, message: expect.stringMatching(/WhatsApp/) });
    expect(await inv.saveSupplierAction(null, form({ ...base, phone: "12-34" }))).toMatchObject({ ok: false, message: expect.stringMatching(/telepon/) });
  });

  it("CS cannot reach purchasing actions at all", async () => {
    await signIn("u_cs");
    expect(await inv.saveSupplierPricesAction(null, form({ id: "sup_aksesori", "price:TAS-TOTE-CNV": "1" }))).toMatchObject({ ok: false });
    expect(await inv.markPoSentAction(null, form({ id: "po_seed_3", via: "whatsapp" }))).toMatchObject({ ok: false });
  });
});

describe("price list, send flag and drafts through actions", () => {
  it("save the price table, mark a PO sent once, and save line prices from a draft", async () => {
    await signIn("u_gudang");
    expect(await inv.saveSupplierPricesAction(null, form({ id: "sup_aksesori", "price:TAS-TOTE-CNV": "30000", "moq:TAS-TOTE-CNV": "20", "price:HIJ-VOAL-MOCCA": "" }))).toMatchObject({ ok: true, message: "2 harga diperbarui" });
    const s = app.db().suppliers!.find((x) => x.id === "sup_aksesori")!;
    expect(s.prices!.find((p) => p.sku === "TAS-TOTE-CNV")).toMatchObject({ unitCost: 30000, minQty: 20 });
    expect(s.prices!.some((p) => p.sku === "HIJ-VOAL-MOCCA")).toBe(false);

    expect(await inv.markPoSentAction(null, form({ id: "po_seed_4", via: "whatsapp" }))).toMatchObject({ ok: true });
    const first = app.db().purchaseOrders!.find((p) => p.id === "po_seed_4")!.sentAt;
    expect(await inv.markPoSentAction(null, form({ id: "po_seed_4", via: "email" }))).toMatchObject({ ok: true });
    expect(app.db().purchaseOrders!.find((p) => p.id === "po_seed_4")).toMatchObject({ sentAt: first, sentVia: "whatsapp" });
    expect(await inv.markPoSentAction(null, form({ id: "po_seed_4", via: "sms" }))).toMatchObject({ ok: false });

    expect(await inv.saveDraftAction(null, form({ id: "po_seed_4", supplierId: "sup_aksesori", warehouseId: "wh_jkt", note: "", "qty:JAM-ANLG-SLV": "10", "cost:JAM-ANLG-SLV": "107000", savePrice: "JAM-ANLG-SLV" }))).toMatchObject({ ok: true });
    expect(app.db().suppliers!.find((x) => x.id === "sup_aksesori")!.prices!.find((p) => p.sku === "JAM-ANLG-SLV")).toMatchObject({ unitCost: 107000, minQty: 5 });
    // Switching supplier with "isi ulang harga" re-prices from the new supplier (no price → last → HPP).
    expect(await inv.saveDraftAction(null, form({ id: "po_seed_4", supplierId: "sup_tekstil", warehouseId: "wh_jkt", note: "", "qty:JAM-ANLG-SLV": "10", "cost:JAM-ANLG-SLV": "107000", reprice: "1" }))).toMatchObject({ ok: true });
    expect(app.db().purchaseOrders!.find((p) => p.id === "po_seed_4")!.lines[0].unitCost).toBe(app.db().products.find((p) => p.sku === "JAM-ANLG-SLV")!.cost);

    expect(await inv.poStatusAction(null, form({ id: "po_seed_4", op: "place", sent: "1" }))).toMatchObject({ ok: true });
    expect(app.db().purchaseOrders!.find((p) => p.id === "po_seed_4")).toMatchObject({ status: "ordered", termsDays: 30 });
  });
});

describe("CSV export route", () => {
  it("returns payables for finance roles and 403 for Gudang", async () => {
    const { GET } = await import("@/app/(app)/finance/payables/export/route");
    await signIn("u_gudang");
    expect((await GET()).status).toBe(403);
    jar.store.clear();
    expect((await GET()).status).toBe(401);
    await signIn("u_owner");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/text\/csv/);
    const text = await res.text();
    const lines = text.trim().split("\n");
    expect(lines[0]).toContain("no_po,pemasok,status_po");
    expect(lines.some((l) => l.includes("UD Rupa Aksesori") && l.includes("Belum dibayar"))).toBe(true);
  });
});

describe("tenant isolation of supplier data", () => {
  it("a second business sees none of tenant #1's suppliers, prices or payables and cannot touch them by id", async () => {
    const signup = await import("@/lib/auth/signup");
    const b = await signup.completeRegistration({ email: "b@toko.id", name: "Bima", businessName: "Toko Bima", password: "password-b-123" });
    g[FALLBACK] = undefined;
    const tenant = await import("@/lib/tenant");
    const asA = <T,>(fn: () => T) => tenant.withTenant("t1", fn);
    const asB = <T,>(fn: () => T) => tenant.withTenant(b.tenant.id, fn);
    const aBefore = JSON.stringify(asA(() => app.dbm.readDB()));

    jar.store.clear();
    const { encrypt } = await import("@/lib/auth/session");
    jar.store.set("session", await encrypt({ userId: b.user.id, email: "b@toko.id", name: "Bima", role: "owner", tenantId: b.tenant.id }));

    // A's ids mean nothing in B.
    expect(await inv.saveSupplierPricesAction(null, form({ id: "sup_aksesori", "price:TAS-TOTE-CNV": "1" }))).toMatchObject({ ok: false });
    expect(await fin.recordSupplierPaymentAction(null, payForm("po_seed_3", "1000"))).toMatchObject({ ok: false });
    expect(await inv.markPoSentAction(null, form({ id: "po_seed_3", via: "email" }))).toMatchObject({ ok: false });
    // B's own supplier lands in B only.
    expect(await inv.saveSupplierAction(null, form({ name: "Pemasok B", contact: "", phone: "", email: "", leadTimeDays: "3", note: "", paymentTermsDays: "0" }))).toMatchObject({ ok: true });
    expect(await fin.setPayableBasisAction(null, form({ basis: "ordered" }))).toMatchObject({ ok: true });

    expect(asB(() => app.dbm.readDB()).suppliers!.map((s) => s.name)).toEqual(["Pemasok B"]);
    expect(asB(() => app.dbm.readDB()).settings.payableBasis).toBe("ordered");
    expect(JSON.stringify(asA(() => app.dbm.readDB()))).toBe(aBefore);

    const { GET } = await import("@/app/(app)/finance/payables/export/route");
    expect((await (await GET()).text()).trim().split("\n")).toHaveLength(1); // header only
  });
});
