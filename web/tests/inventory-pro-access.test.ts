import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { can, canSeePath, type Role } from "@/lib/auth/roles";
import { freshApp, type App } from "./helpers";

const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => cache);
vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));
const jar = vi.hoisted(() => {
  const store = new Map<string, string>();
  return { store, api: { get: (k: string) => (store.has(k) ? { name: k, value: store.get(k)! } : undefined) } };
});
vi.mock("next/headers", () => ({ cookies: async () => jar.api, headers: async () => new Headers() }));

const form = (entries: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) for (const x of [v].flat()) f.append(k, x);
  return f;
};

describe("inventory extension permissions", () => {
  it("landed costs and valuation are Owner/Admin; Gudang does lots, production, labels, receiving", () => {
    expect(can("owner", "inventory.valuation")).toBe(true);
    expect(can("admin", "inventory.valuation")).toBe(true);
    expect(can("gudang", "inventory.valuation")).toBe(false);
    expect(can("cs", "inventory.valuation")).toBe(false);
    expect(canSeePath("gudang", "/landed-costs")).toBe(false);
    expect(canSeePath("admin", "/landed-costs/lc_1")).toBe(true);
    for (const p of ["/lots", "/production", "/production/mo_1", "/labels", "/dropship", "/purchasing/restock"]) expect(canSeePath("gudang", p), p).toBe(true);
    expect(canSeePath("cs", "/lots")).toBe(true);
    expect(canSeePath("cs", "/production")).toBe(false);
    expect(canSeePath("cs", "/dropship")).toBe(false);
  });
});

describe("inventory extension actions", () => {
  let app: App;
  let act: typeof import("@/app/stock-pro-actions");
  const users = [
    { id: "u_owner", email: "owner@toko.id", name: "Owner", role: "owner" },
    { id: "u_admin", email: "admin@toko.id", name: "Admin", role: "admin" },
    { id: "u_gudang", email: "gudang@toko.id", name: "Gudang", role: "gudang" },
    { id: "u_cs", email: "cs@toko.id", name: "CS", role: "cs" },
  ];
  async function signIn(role: Role) {
    const u = users.find((x) => x.role === role)!;
    const { encrypt } = await import("@/lib/auth/session");
    jar.store.set("session", await encrypt({ userId: u.id, email: u.email, name: u.name, role }));
  }

  beforeEach(async () => {
    cache.revalidatePath.mockReset();
    jar.store.clear();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omni-invpro-"));
    const usersFile = path.join(dir, "users.json");
    fs.writeFileSync(usersFile, JSON.stringify(users.map((u) => ({ ...u, passwordHash: "x", createdAt: "2026-01-01" }))));
    app = await freshApp({ USERS_FILE: usersFile });
    act = await import("@/app/stock-pro-actions");
  });

  const lcForm = () => form({ date: "2026-11-30", poId: "po_seed_1", method: "value", lineKind: "freight", lineLabel: "Ongkir", lineAmount: "10.000", vendorId: "", note: "" });

  it.each<[string, Role, () => Promise<unknown>]>([
    ["gudang: landed cost", "gudang", () => act.saveLandedCostAction(null, lcForm())],
    ["gudang: post landed cost", "gudang", () => act.postLandedCostAction(null, form({ id: "lc_seed_1" }))],
    ["gudang: purchase units", "gudang", () => act.savePurchaseUnitsAction(null, form({ sku: "TAS-TOTE-CNV", baseUnit: "pcs", unitName: "karton", unitFactor: "24" }))],
    ["gudang: dropship setting", "gudang", () => act.setDropshipAction(null, form({ sku: "JAM-ANLG-SLV", on: "1", supplierId: "sup_aksesori", qty: "5" }))],
    ["cs: production", "cs", () => act.createProductionAction(null, form({ bomId: "bom_seed_1", qty: "1", warehouseId: "wh_jkt" }))],
    ["cs: write off lot", "cs", () => act.writeOffLotAction(null, form({ sku: "SRM-NIA-30", warehouseId: "wh_sby", lotNo: "SN2403X", qty: "1" }))],
    ["cs: reorder rules", "cs", () => act.saveReorderRulesAction(null, form({ "min:TAS-TOTE-CNV|wh_jkt": "1", "max:TAS-TOTE-CNV|wh_jkt": "2" }))],
    ["cs: generate barcodes", "cs", () => act.generateBarcodesAction(null, form({}))],
    ["cs: pay landed cost", "cs", () => act.landedCostPaymentAction(null, form({ id: "lc_seed_1", date: "2026-11-30", amount: "1000", method: "transfer" }))],
  ])("%s -> denied, nothing written", async (_, role, fn) => {
    await signIn(role);
    const before = JSON.stringify(app.db());
    const r = (await fn()) as { ok: boolean; message: string };
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/Akses ditolak/);
    expect(JSON.stringify(app.db())).toBe(before);
  });

  it("Gudang writes off an expired lot, runs production and records a dropship resi; Admin posts a landed cost", async () => {
    await signIn("gudang");
    expect(await act.writeOffLotAction(null, form({ sku: "SRM-NIA-30", warehouseId: "wh_sby", lotNo: "SN2403X", qty: "4" }))).toMatchObject({ ok: true });
    expect((app.db().lots ?? []).some((l) => l.lotNo === "SN2403X")).toBe(false);
    expect(await act.completeProductionAction(null, form({ id: "mo_seed_2" }))).toMatchObject({ ok: true });
    const po = await import("@/lib/inventory/purchasing");
    po.placePurchaseOrder("po_seed_ds_1");
    expect(await act.recordDropshipShipmentAction(null, form({ poId: "po_seed_ds_1", orderId: "od_seed_ds_1", trackingNo: "JP9988776655", courier: "J&T" }))).toMatchObject({ ok: true });
    expect(app.db().orders.find((o) => o.id === "od_seed_ds_1")!.trackingNo).toBe("JP9988776655");
    await signIn("admin");
    expect(await act.saveLandedCostAction(null, lcForm())).toMatchObject({ ok: true });
    const draft = app.db().landedCosts!.find((l) => l.status === "draft")!;
    expect(draft.lines[0].amount).toBe(10000);
    expect(await act.postLandedCostAction(null, form({ id: draft.id }))).toMatchObject({ ok: true });
  });
});

describe("tenant isolation", () => {
  it("lots, recipes, rules and landed costs stay in their tenant", async () => {
    const app = await freshApp();
    const { withTenant } = await import("@/lib/tenant");
    const mo = await import("@/lib/inventory/production");
    const lots = await import("@/lib/inventory/lots");
    withTenant("t1", () => mo.saveBom({ sku: "TAS-TOTE-CNV", components: [{ sku: "TOP-BUCKET-HTM", qty: 1 }], extraCost: 0, note: "" }));
    const other = withTenant("bisolated01", () => app.dbm.readDB());
    expect(other.boms ?? []).toEqual([]);
    expect(other.lots ?? []).toEqual([]);
    expect(other.landedCosts ?? []).toEqual([]);
    expect(other.reorderRules ?? []).toEqual([]);
    expect(withTenant("bisolated01", () => lots.expiryReport(app.dbm.readDB(), 90))).toEqual([]);
    expect(withTenant("t1", () => mo.listBoms(app.dbm.readDB()).length)).toBeGreaterThan(1);
    // Work in the other tenant never reaches tenant #1.
    withTenant("bisolated01", () => app.dbm.writeDB((db) => void (db.reorderRules = [{ sku: "X", warehouseId: "wh_utama", min: 1, max: 2 }])));
    expect(withTenant("t1", () => app.dbm.readDB().reorderRules!.some((r) => r.sku === "X"))).toBe(false);
  });
});
