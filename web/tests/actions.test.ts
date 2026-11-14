import { beforeEach, describe, expect, it, vi } from "vitest";
import { addOrder, freshApp, orderOf, testSessionToken, type App } from "./helpers";

const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => cache);

// Server actions read the session cookie; provide an in-memory jar.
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
let actions: typeof import("@/app/actions");
beforeEach(async () => {
  cache.revalidatePath.mockReset();
  app = await freshApp();
  jar.store.clear();
  jar.store.set("session", await testSessionToken());
  actions = await import("@/app/actions");
});

describe("server action validation", () => {
  it.each<[string, () => Promise<unknown>, RegExp]>([
    ["bulk: no ids", () => actions.bulkOrderAction(null, form({ op: "ship" })), /minimal satu/],
    ["bulk: unknown op", () => actions.bulkOrderAction(null, form({ ids: "od_1", op: "delete" })), /tidak dikenal/],
    ["bulk: process nothing eligible", () => actions.bulkOrderAction(null, form({ ids: "nope", op: "process" })), /Perlu Diproses/],
    ["adjust: bad mode", () => actions.adjustStockAction(null, form({ sku: "TAS-TOTE-CNV", warehouseId: "wh_jkt", mode: "add", qty: "1" })), /Mode/],
    ["adjust: negative qty", () => actions.adjustStockAction(null, form({ sku: "TAS-TOTE-CNV", warehouseId: "wh_jkt", mode: "in", qty: "-1" })), /qty/],
    ["adjust: fractional qty", () => actions.adjustStockAction(null, form({ sku: "TAS-TOTE-CNV", warehouseId: "wh_jkt", mode: "in", qty: "1.5" })), /qty/],
    ["adjust: non-numeric qty", () => actions.adjustStockAction(null, form({ sku: "TAS-TOTE-CNV", warehouseId: "wh_jkt", mode: "in", qty: "abc" })), /qty/],
    ["adjust: unknown warehouse", () => actions.adjustStockAction(null, form({ sku: "TAS-TOTE-CNV", warehouseId: "", mode: "in", qty: "1" })), /Gudang/],
    ["adjust: unknown sku", () => actions.adjustStockAction(null, form({ sku: "NOPE", warehouseId: "wh_jkt", mode: "in", qty: "1" })), /SKU/],
    ["transfer: same warehouse", () => actions.transferStockAction(null, form({ sku: "TAS-TOTE-CNV", from: "wh_jkt", to: "wh_jkt", qty: "1" })), /berbeda/],
    ["transfer: zero qty", () => actions.transferStockAction(null, form({ sku: "TAS-TOTE-CNV", from: "wh_jkt", to: "wh_sby", qty: "0" })), /qty/],
    ["transfer: too much", () => actions.transferStockAction(null, form({ sku: "TAS-TOTE-CNV", from: "wh_jkt", to: "wh_sby", qty: "100000" })), /tidak cukup/],
    ["product: bad sku", () => actions.saveProductAction(null, form({ sku: "a b", name: "x", isNew: "1", cost: "1", price: "1", weightGram: "1" })), /SKU/],
    ["product: empty name", () => actions.saveProductAction(null, form({ sku: "ABC-1", name: " ", isNew: "1", cost: "1", price: "1", weightGram: "1" })), /Nama/],
    ["product: negative price", () => actions.saveProductAction(null, form({ sku: "ABC-1", name: "x", isNew: "1", cost: "1", price: "-5", weightGram: "1" })), /price/],
    ["product: duplicate", () => actions.saveProductAction(null, form({ sku: "tas-tote-cnv", name: "x", isNew: "1", cost: "1", price: "1", weightGram: "1" })), /sudah ada/],
    ["store: bad channel", () => actions.addStoreAction(null, form({ channel: "lazada", name: "x" })), /Channel/],
    ["store: empty name", () => actions.addStoreAction(null, form({ channel: "shopee", name: "" })), /Nama toko/],
    ["settings: >100%", () => actions.saveSettingsAction(null, form({ stockPushPercent: "101", lowStockThreshold: "5", defaultWarehouseId: "wh_jkt" })), /maksimal 100/],
    ["settings: unknown warehouse", () => actions.saveSettingsAction(null, form({ stockPushPercent: "90", lowStockThreshold: "5", defaultWarehouseId: "" })), /Gudang/],
    ["order warehouse: unknown", () => actions.setOrderWarehouseAction(null, form({ id: app.db().orders.find((o) => !o.stockDeducted)!.id, warehouseId: "wh_nope" })), /Gudang/],
    ["map: unknown listing", () => actions.mapListingAction(null, form({ listingId: "nope", sku: "TAS-TOTE-CNV" })), /tidak ditemukan/],
  ])("%s -> {ok:false}, nothing persisted, no revalidate", async (_, fn, msg) => {
    const before = JSON.stringify(app.db());
    const r = (await fn()) as { ok: boolean; message: string };
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(msg);
    expect(JSON.stringify(app.db())).toBe(before);
    expect(cache.revalidatePath).not.toHaveBeenCalled();
  });
});

describe("server action happy paths", () => {
  it("bulk ship flow updates orders and revalidates the layout", async () => {
    const id = addOrder(app, [{ sku: "TAS-TOTE-CNV", qty: 1 }]);
    expect(await actions.bulkOrderAction(null, form({ ids: id, op: "paid" }))).toMatchObject({ ok: true });
    expect(await actions.bulkOrderAction(null, form({ ids: id, op: "process" }))).toMatchObject({ ok: true, message: "1 pesanan siap kirim" });
    expect(await actions.bulkOrderAction(null, form({ ids: id, op: "ship" }))).toMatchObject({ ok: true });
    expect(orderOf(app.db(), id).status).toBe("shipped");
    expect(cache.revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("saveProduct upper-cases the SKU and applies defaults", async () => {
    const r = await actions.saveProductAction(null, form({ sku: "new-sku-9", name: "Baru", isNew: "1", cost: "1000", price: "2000", weightGram: "100" }));
    expect(r).toMatchObject({ ok: true });
    expect(app.db().products.find((p) => p.sku === "NEW-SKU-9")).toMatchObject({ category: "Lainnya", emoji: "📦", price: 2000 });
  });

  it("saveSettings persists and re-syncs listings", async () => {
    const r = await actions.saveSettingsAction(null, form({ stockPushPercent: "50", lowStockThreshold: "3", defaultWarehouseId: "wh_sby" }));
    expect(r).toMatchObject({ ok: true });
    expect(app.db().settings).toEqual({ stockPushPercent: 50, lowStockThreshold: 3, defaultWarehouseId: "wh_sby" });
    const l = app.db().listings.find((x) => x.sku === "TAS-TOTE-CNV")!;
    expect(l.stock).toBe(app.erp.pushQty(app.db(), "TAS-TOTE-CNV"));
  });

  it("pullOrders and syncAll work in demo mode", async () => {
    expect(await actions.pullOrdersAction(null, form({}))).toMatchObject({ ok: true });
    expect(await actions.syncAllStockAction()).toMatchObject({ ok: true });
  });

  it("toggleAutoSync / removeStore / resetDemo", async () => {
    expect(await actions.toggleAutoSyncAction(null, form({ storeId: "st_tiktok_1", on: "0" }))).toMatchObject({ ok: true, message: "Auto-sync dimatikan" });
    expect(app.db().stores.find((s) => s.id === "st_tiktok_1")!.autoSync).toBe(false);
    expect(await actions.removeStoreAction(null, form({ storeId: "st_tiktok_1" }))).toMatchObject({ ok: true });
    expect(app.db().listings.some((l) => l.storeId === "st_tiktok_1")).toBe(false);
    expect(await actions.resetDemoAction()).toMatchObject({ ok: true });
    expect(app.db().stores).toHaveLength(3);
  });
});

describe("server actions require a session", () => {
  it("rejects every action when signed out, without touching data", async () => {
    jar.store.clear();
    const before = JSON.stringify(app.db());
    const calls: (() => Promise<{ ok: boolean; message: string } | null>)[] = [
      () => actions.resetDemoAction(),
      () => actions.adjustStockAction(null, form({ sku: "TAS-TOTE-CNV", warehouseId: "wh_jkt", mode: "in", qty: "5" })),
      () => actions.bulkOrderAction(null, form({ ids: "od_1", op: "cancel" })),
      () => actions.syncAllStockAction(),
      () => actions.addStoreAction(null, form({ channel: "shopee", name: "x" })),
    ];
    for (const c of calls) {
      const r = await c();
      expect(r?.ok).toBe(false);
      expect(r?.message).toMatch(/Sesi berakhir/);
    }
    expect(JSON.stringify(app.db())).toBe(before);
    expect(cache.revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects a forged session cookie", async () => {
    jar.store.set("session", "eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOiJ4IiwiZW1haWwiOiJ4In0.forged");
    const r = await actions.adjustStockAction(null, form({ sku: "TAS-TOTE-CNV", warehouseId: "wh_jkt", mode: "in", qty: "5" }));
    expect(r).toEqual({ ok: false, message: expect.stringMatching(/Sesi berakhir/) });
  });
});
