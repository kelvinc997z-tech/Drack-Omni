import { beforeEach, describe, expect, it, vi } from "vitest";
import { freshApp, rowOf, testSessionToken, type App } from "./helpers";

const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => cache);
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

let app: App;
let actions: typeof import("@/app/inventory-actions");
beforeEach(async () => {
  app = await freshApp();
  jar.store.clear();
  jar.store.set("session", await testSessionToken());
  actions = await import("@/app/inventory-actions");
});

describe("inventory server actions", () => {
  it("refuse without a session and persist nothing", async () => {
    jar.store.clear();
    const before = JSON.stringify(app.db());
    const r = await actions.saveBinsAction(null, form({ warehouseId: "wh_jkt", "bin:TAS-TOTE-CNV": "Z-9" }));
    expect(r?.ok).toBe(false);
    expect(JSON.stringify(app.db())).toBe(before);
  });

  it("receive a PO from form fields and save bins", async () => {
    const before = rowOf(app.db(), "SPT-SNK-PTH-42", "wh_jkt").onHand;
    const r = await actions.receivePoAction(null, form({ id: "po_seed_3", warehouseId: "wh_jkt", "rcv:SPT-SNK-PTH-42": "10" }));
    expect(r).toEqual({ ok: true, message: "10 unit diterima & stok disinkronkan" });
    expect(rowOf(app.db(), "SPT-SNK-PTH-42", "wh_jkt").onHand).toBe(before + 10);
    expect((await actions.receivePoAction(null, form({ id: "po_seed_3", warehouseId: "wh_jkt", "rcv:SPT-SNK-PTH-42": "1.5" })))?.message).toMatch(/tidak valid/);
    expect((await actions.saveBinsAction(null, form({ warehouseId: "wh_jkt", "bin:TAS-TOTE-CNV": "z-9" })))?.ok).toBe(true);
    expect(app.db().bins!.find((b) => b.sku === "TAS-TOTE-CNV" && b.warehouseId === "wh_jkt")!.code).toBe("Z-9");
  });

  it("validate stocktake counts and accept scans by SKU", async () => {
    const r = await actions.saveCountsAction(null, form({ id: "so_seed_1", "count:TAS-TOTE-CNV": "-1" }));
    expect(r).toMatchObject({ ok: false });
    expect((await actions.scanCountAction(null, form({ id: "so_seed_1", code: "tas-tote-cnv", qty: "2" })))?.ok).toBe(true);
  });
});
