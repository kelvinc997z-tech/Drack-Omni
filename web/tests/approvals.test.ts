import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { approvalReason, approveBlock, assertPlaceable, decide, effectiveState, onPoEdited, pendingApprovals, pendingFor, saveApprovalSettings, submitForApproval, type ApprovalActor } from "@/lib/approvals";
import type { Role } from "@/lib/auth/roles";
import { buildEmptyDB } from "@/lib/seed";
import type { DB, PurchaseOrder } from "@/lib/types";
import { freshApp, type App } from "./helpers";

const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => cache);
const jar = vi.hoisted(() => {
  const store = new Map<string, string>();
  return { store, api: { get: (k: string) => (store.has(k) ? { name: k, value: store.get(k)! } : undefined) } };
});
vi.mock("next/headers", () => ({ cookies: async () => jar.api, headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));

const owner: ApprovalActor = { userId: "u_owner", name: "Owner", role: "owner" };
const admin: ApprovalActor = { userId: "u_admin", name: "Admin", role: "admin" };
const admin2: ApprovalActor = { userId: "u_admin2", name: "Admin 2", role: "admin" };
const gudang: ApprovalActor = { userId: "u_gudang", name: "Gudang", role: "gudang" };

function po(over: Partial<PurchaseOrder> = {}): PurchaseOrder {
  return { id: "po1", number: "PO-1", supplierId: "s1", warehouseId: "w1", status: "draft", createdAt: "", orderedAt: null, expectedAt: null, closedAt: null, note: "", lines: [{ sku: "A", qty: 10, unitCost: 600_000, receivedQty: 0 }], receipts: [], ...over };
}
function dbOn(over: Partial<NonNullable<DB["settings"]["purchaseApproval"]>> = {}) {
  const db = buildEmptyDB();
  saveApprovalSettings(db, { enabled: true, threshold: 5_000_000, gudangAll: false, adminCanApprove: false, ...over });
  return db;
}

describe("approval rules", () => {
  it("off by default: nothing needs approval and nothing blocks placing", () => {
    const db = buildEmptyDB();
    const p = po();
    db.purchaseOrders = [p];
    expect(approvalReason(db, p)).toBeNull();
    expect(() => assertPlaceable(db, p)).not.toThrow();
    expect(pendingApprovals(db)).toEqual([]);
    expect(() => submitForApproval(db, p, owner)).toThrow(/tidak aktif/);
  });

  it("threshold: strictly above the limit; optionally every PO created by Gudang", () => {
    const db = dbOn();
    expect(approvalReason(db, po())).toMatch(/di atas batas Rp\s5.000.000/); // 6.000.000
    expect(approvalReason(db, po({ lines: [{ sku: "A", qty: 10, unitCost: 500_000, receivedQty: 0 }] }))).toBeNull(); // exactly 5.000.000
    const small = po({ lines: [{ sku: "A", qty: 1, unitCost: 1000, receivedQty: 0 }], createdBy: gudang });
    expect(approvalReason(db, small)).toBeNull();
    expect(approvalReason(dbOn({ gudangAll: true }), small)).toMatch(/Gudang/);
    expect(approvalReason(dbOn({ gudangAll: true }), po({ lines: small.lines, createdBy: admin }))).toBeNull();
  });

  it("submit → pending blocks placing → approve allows it; the trail records who, when and the note", () => {
    const db = dbOn();
    const p = po({ createdBy: gudang });
    db.purchaseOrders = [p];
    expect(() => assertPlaceable(db, p)).toThrow(/perlu disetujui dulu/);
    submitForApproval(db, p, gudang, "Stok habis");
    expect(effectiveState(p)).toBe("pending");
    expect(() => submitForApproval(db, p, gudang)).toThrow(/sudah menunggu/);
    expect(() => assertPlaceable(db, p)).toThrow(/menunggu persetujuan/);
    expect(pendingApprovals(db)).toHaveLength(1);
    expect(pendingFor(db, owner)).toBe(1);
    expect(pendingFor(db, admin)).toBe(0); // admin not allowed by settings
    decide(db, p, owner, "approve", "OK");
    expect(() => assertPlaceable(db, p)).not.toThrow();
    expect(p.approval!.log.map((e) => [e.action, e.by, e.note])).toEqual([["submit", "Gudang", "Stok habis"], ["approve", "Owner", "OK"]]);
    expect(p.approval!.decidedBy).toEqual(owner);
    expect(pendingApprovals(db)).toHaveLength(0);
  });

  it("only Owner, or Admin when allowed; Gudang/CS never", () => {
    const db = dbOn();
    const p = po({ createdBy: gudang });
    submitForApproval(db, p, gudang);
    expect(approveBlock(db, p, admin)).toMatch(/Admin belum diizinkan/);
    expect(approveBlock(db, p, gudang)).toMatch(/Hanya Owner/);
    expect(approveBlock(db, p, { userId: "c", name: "CS", role: "cs" })).toMatch(/Hanya Owner/);
    expect(() => decide(db, p, admin, "approve")).toThrow(/Admin belum diizinkan/);
    const db2 = dbOn({ adminCanApprove: true });
    expect(approveBlock(db2, p, admin)).toBeNull();
  });

  it("self-approval: an Admin cannot approve a PO they created or submitted; the Owner can", () => {
    const db = dbOn({ adminCanApprove: true });
    const mine = po({ createdBy: admin });
    submitForApproval(db, mine, admin);
    expect(() => decide(db, mine, admin, "approve")).toThrow(/disetujui orang lain/);
    expect(pendingFor(db, admin)).toBe(0);
    decide(db, mine, admin2, "approve");
    expect(effectiveState(mine)).toBe("approved");
    // Submitted by the admin but created by someone else still counts as their own.
    const submitted = po({ id: "po2", createdBy: gudang });
    submitForApproval(db, submitted, admin);
    expect(approveBlock(db, submitted, admin)).toMatch(/orang lain/);
    const ownerOwn = po({ id: "po3", createdBy: owner });
    submitForApproval(db, ownerOwn, owner);
    expect(() => decide(db, ownerOwn, owner, "approve")).not.toThrow();
  });

  it("reject needs a reason; a rejected PO cannot be placed until edited and resubmitted", () => {
    const db = dbOn();
    const p = po({ createdBy: gudang });
    submitForApproval(db, p, gudang);
    expect(() => decide(db, p, owner, "reject", "")).toThrow(/alasan/);
    decide(db, p, owner, "reject", "Terlalu banyak, kurangi");
    expect(() => assertPlaceable(db, p)).toThrow(/ditolak: Terlalu banyak/);
    p.lines[0].qty = 9;
    submitForApproval(db, p, gudang, "Sudah dikurangi");
    expect(effectiveState(p)).toBe("pending");
    expect(p.approval!.log.map((e) => e.action)).toEqual(["submit", "reject", "submit"]);
  });

  it("changing an approved PO (lines, total, supplier) sends it back to approval", () => {
    const db = dbOn();
    const p = po({ createdBy: gudang });
    submitForApproval(db, p, gudang);
    decide(db, p, owner, "approve");
    onPoEdited(db, p); // nothing changed
    expect(effectiveState(p)).toBe("approved");
    p.lines[0].unitCost = 650_000;
    expect(effectiveState(p)).toBe("pending"); // even before onPoEdited runs
    expect(() => assertPlaceable(db, p)).toThrow(/menunggu/);
    onPoEdited(db, p);
    expect(p.approval!.state).toBe("pending");
    expect(p.approval!.log.at(-1)).toMatchObject({ action: "reset", role: "system" });
    decide(db, p, owner, "approve");
    p.supplierId = "s2";
    expect(effectiveState(p)).toBe("pending");
  });

  it("disabling approvals releases pending POs (no block, no count)", () => {
    const db = dbOn();
    const p = po({ createdBy: gudang });
    db.purchaseOrders = [p];
    submitForApproval(db, p, gudang);
    saveApprovalSettings(db, { enabled: false, threshold: 5_000_000, gudangAll: false, adminCanApprove: false });
    expect(() => assertPlaceable(db, p)).not.toThrow();
    expect(pendingApprovals(db)).toEqual([]);
  });
});

// ---- Through the real purchasing module and server actions --------------------------------------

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

describe("approvals in the PO flow (actions)", () => {
  let app: App;
  let inv: typeof import("@/app/inventory-actions");
  let appr: typeof import("@/app/approval-actions");
  beforeEach(async () => {
    jar.store.clear();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omni-appr-"));
    const usersFile = path.join(dir, "users.json");
    fs.writeFileSync(usersFile, JSON.stringify(users.map((u) => ({ ...u, passwordHash: "x", createdAt: "2026-01-01" }))));
    app = await freshApp({ USERS_FILE: usersFile });
    inv = await import("@/app/inventory-actions");
    appr = await import("@/app/approval-actions");
  });
  afterEach(() => {
    g[FALLBACK] = "t1";
  });

  const draft = () => app.db().purchaseOrders!.find((p) => p.id === "po_seed_4")!; // draft, 10 × 110.000

  it("approvals off (default): placing works exactly as before", async () => {
    expect(app.db().settings.purchaseApproval).toBeUndefined();
    await signIn("u_gudang");
    expect(await inv.poStatusAction(null, form({ id: "po_seed_4", op: "place" }))).toMatchObject({ ok: true });
    expect(draft().status).toBe("ordered");
    expect(draft().approval).toBeUndefined();
  });

  it("only the Owner changes the settings", async () => {
    const settings = form({ enabled: "1", threshold: "1.000.000", gudangAll: "1", adminCanApprove: "" });
    await signIn("u_admin");
    expect(await appr.saveApprovalSettingsAction(null, settings)).toMatchObject({ ok: false, message: expect.stringMatching(/Hanya Owner/) });
    await signIn("u_gudang");
    expect(await appr.saveApprovalSettingsAction(null, settings)).toMatchObject({ ok: false });
    await signIn("u_owner");
    expect(await appr.saveApprovalSettingsAction(null, settings)).toMatchObject({ ok: true });
    expect(app.db().settings.purchaseApproval).toEqual({ enabled: true, threshold: 1_000_000, gudangAll: true, adminCanApprove: false });
  });

  it("full flow: Gudang creates and submits, cannot place or approve; Owner approves; edit sends back; Gudang places", async () => {
    await signIn("u_owner");
    await appr.saveApprovalSettingsAction(null, form({ enabled: "1", threshold: "1.000.000" }));
    await signIn("u_gudang");
    expect(await inv.createPurchaseOrderAction(null, form({ supplierId: "sup_tekstil", warehouseId: "wh_jkt", note: "" }))).toMatchObject({ ok: true });
    const created = app.db().purchaseOrders!.at(-1)!;
    expect(created.createdBy).toEqual({ userId: "u_gudang", name: "Gudang", role: "gudang" });

    // po_seed_4 total is 1.100.000 > 1.000.000
    expect(await inv.poStatusAction(null, form({ id: "po_seed_4", op: "place" }))).toMatchObject({ ok: false, message: expect.stringMatching(/perlu disetujui/) });
    expect(await appr.submitPoApprovalAction(null, form({ id: "po_seed_4", note: "Jam habis" }))).toMatchObject({ ok: true });
    expect(await appr.decidePoAction(null, form({ id: "po_seed_4", op: "approve" }))).toMatchObject({ ok: false, message: expect.stringMatching(/Hanya Owner/) });
    await signIn("u_admin");
    expect(await appr.decidePoAction(null, form({ id: "po_seed_4", op: "approve" }))).toMatchObject({ ok: false, message: expect.stringMatching(/Admin belum diizinkan/) });
    await signIn("u_owner");
    expect(await appr.decidePoAction(null, form({ id: "po_seed_4", op: "approve", note: "Lanjut" }))).toMatchObject({ ok: true });

    // Gudang raises the qty: back to waiting, cannot place.
    await signIn("u_gudang");
    expect(await inv.saveDraftAction(null, form({ id: "po_seed_4", supplierId: "sup_aksesori", warehouseId: "wh_jkt", note: "", "qty:JAM-ANLG-SLV": "12", "cost:JAM-ANLG-SLV": "110000" }))).toMatchObject({ ok: true });
    expect(draft().approval!.state).toBe("pending");
    expect(await inv.poStatusAction(null, form({ id: "po_seed_4", op: "place" }))).toMatchObject({ ok: false, message: expect.stringMatching(/menunggu persetujuan/) });
    // Adding a line through addPoLine does the same after a fresh approval.
    await signIn("u_owner");
    await appr.decidePoAction(null, form({ id: "po_seed_4", op: "approve" }));
    await signIn("u_gudang");
    await inv.addPoLineAction(null, form({ id: "po_seed_4", sku: "TAS-TOTE-CNV", qty: "1" }));
    expect(draft().approval!.state).toBe("pending");
    await signIn("u_owner");
    await appr.decidePoAction(null, form({ id: "po_seed_4", op: "approve" }));
    await signIn("u_gudang");
    expect(await inv.poStatusAction(null, form({ id: "po_seed_4", op: "place" }))).toMatchObject({ ok: true });
    expect(draft().status).toBe("ordered");
    expect(draft().approval!.log.map((e) => e.action)).toEqual(["submit", "approve", "reset", "approve", "reset", "approve"]);
  });

  it("reject with a reason; CS cannot submit (no purchasing permission)", async () => {
    await signIn("u_owner");
    await appr.saveApprovalSettingsAction(null, form({ enabled: "1", threshold: "0" }));
    await signIn("u_cs");
    expect(await appr.submitPoApprovalAction(null, form({ id: "po_seed_4" }))).toMatchObject({ ok: false, message: expect.stringMatching(/Akses ditolak/) });
    await signIn("u_gudang");
    await appr.submitPoApprovalAction(null, form({ id: "po_seed_4" }));
    await signIn("u_owner");
    expect(await appr.decidePoAction(null, form({ id: "po_seed_4", op: "reject", note: "" }))).toMatchObject({ ok: false });
    expect(await appr.decidePoAction(null, form({ id: "po_seed_4", op: "reject", note: "Harga terlalu tinggi" }))).toMatchObject({ ok: true });
    expect(draft().approval).toMatchObject({ state: "rejected", reason: "Harga terlalu tinggi" });
  });

  it("tenant isolation: another business cannot submit or decide on tenant #1's PO", async () => {
    await signIn("u_owner");
    await appr.saveApprovalSettingsAction(null, form({ enabled: "1", threshold: "0" }));
    await signIn("u_gudang");
    await appr.submitPoApprovalAction(null, form({ id: "po_seed_4" }));
    const before = JSON.stringify(draft());
    const signup = await import("@/lib/auth/signup");
    const b = await signup.completeRegistration({ email: "b@toko.id", name: "Bima", businessName: "Toko Bima", password: "password-b-123" });
    g[FALLBACK] = undefined;
    const { encrypt } = await import("@/lib/auth/session");
    jar.store.set("session", await encrypt({ userId: b.user.id, email: "b@toko.id", name: "Bima", role: "owner", tenantId: b.tenant.id }));
    expect(await appr.decidePoAction(null, form({ id: "po_seed_4", op: "approve" }))).toMatchObject({ ok: false, message: expect.stringMatching(/tidak ditemukan/) });
    expect(await appr.saveApprovalSettingsAction(null, form({ enabled: "1", threshold: "5" }))).toMatchObject({ ok: true });
    const tenant = await import("@/lib/tenant");
    expect(JSON.stringify(tenant.withTenant("t1", () => app.dbm.readDB().purchaseOrders!.find((p) => p.id === "po_seed_4")))).toBe(before);
    expect(tenant.withTenant("t1", () => app.dbm.readDB().settings.purchaseApproval!.threshold)).toBe(0);
    expect(tenant.withTenant(b.tenant.id, () => app.dbm.readDB().settings.purchaseApproval!.threshold)).toBe(5);
  });
});
