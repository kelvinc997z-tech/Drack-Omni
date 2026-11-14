import { beforeEach, describe, expect, it } from "vitest";
import { addOrder, expectInvariants, freshApp, type App } from "./helpers";

const SKU = "KAO-BSC-NAV-L";
let app: App;
beforeEach(async () => {
  app = await freshApp();
});

const setAvailable = async (n: number) => {
  for (const wh of ["wh_jkt", "wh_sby"]) {
    const r = app.db().stock.find((s) => s.sku === SKU && s.warehouseId === wh)!;
    await app.erp.adjustStock({ sku: SKU, warehouseId: wh, mode: "set", qty: r.reserved + (wh === "wh_jkt" ? n : 0), note: "" });
  }
};

describe("stockPushPercent buffer", () => {
  it.each([
    [100, 7, 7],
    [50, 7, 3],
    [33, 10, 3],
    [33, 3, 0],
    [90, 1, 0],
    [0, 50, 0],
    [29, 100, 29],
    [57, 100, 57],
  ])("%i%% of %i available pushes %i (floored, never rounded up)", async (pct, avail, expected) => {
    await app.erp.updateSettings({ stockPushPercent: pct });
    await setAvailable(avail);
    expect(app.erp.stockOf(app.db(), SKU).available).toBe(avail);
    expect(app.erp.pushQty(app.db(), SKU)).toBe(expected);
    for (const l of app.db().listings.filter((x) => x.sku === SKU)) expect(l.stock).toBe(expected);
  });

  it("stockOf never reports negative available", () => {
    const db = structuredClone(app.db());
    db.stock = [{ sku: SKU, warehouseId: "wh_jkt", onHand: 1, reserved: 4 }];
    expect(app.erp.stockOf(db, SKU)).toEqual({ onHand: 1, reserved: 4, available: 0 });
    expect(app.erp.pushQty(db, SKU)).toBe(0);
  });

  it("changing the push percentage re-syncs every auto-sync listing", async () => {
    await app.erp.updateSettings({ stockPushPercent: 50 });
    expectInvariants(app.db(), app.erp.pushQty);
  });
});

describe("syncStock and auto-sync switch", () => {
  it("skips stores with auto-sync off unless forced", async () => {
    app.erp.setAutoSync("st_tiktok_1", false);
    const tiktok = () => app.db().listings.find((l) => l.storeId === "st_tiktok_1" && l.sku === SKU)!;
    const shopee = () => app.db().listings.find((l) => l.storeId === "st_shopee_1" && l.sku === SKU)!;
    const stale = tiktok().stock;
    await app.erp.adjustStock({ sku: SKU, warehouseId: "wh_jkt", mode: "in", qty: 9, note: "" });
    expect(shopee().stock).toBe(app.erp.pushQty(app.db(), SKU));
    expect(tiktok().stock).toBe(stale);

    const r = await app.erp.syncStock([SKU], { force: true });
    expect(r.filter((x) => x.listingId === tiktok().id)).toEqual([{ listingId: tiktok().id, qty: stale + 9, ok: true }]);
    expect(tiktok().stock).toBe(stale + 9);
  });

  it("non-forced sync only pushes listings whose quantity changed and writes a log per store", async () => {
    expect(await app.erp.syncStock()).toEqual([]);
    const id = addOrder(app, [{ sku: SKU, qty: 1 }]);
    const logs = app.db().syncLogs.length;
    await app.erp.changeOrderStatus([id], "to_process");
    const stores = new Set(app.db().listings.filter((l) => l.sku === SKU).map((l) => l.storeId));
    const newLogs = app.db().syncLogs.slice(logs);
    expect(newLogs.map((l) => l.storeId).sort()).toEqual([...stores].sort());
    expect(newLogs.every((l) => l.kind === "stock" && l.ok)).toBe(true);
  });

  it("ignores inactive listings and disconnected stores", async () => {
    const l = app.db().listings.find((x) => x.storeId === "st_shopee_1" && x.sku === SKU)!;
    app.erp.setListingStatus(l.id, "inactive");
    app.dbm.writeDB((db) => (db.stores.find((s) => s.id === "st_tiktok_1")!.status = "expired"));
    const r = await app.erp.syncStock([SKU], { force: true });
    const ids = r.map((x) => x.listingId);
    expect(ids).not.toContain(l.id);
    for (const id of ids) expect(app.db().listings.find((x) => x.id === id)!.storeId).toBe("st_tokped_1");
  });

  it("re-enabling auto-sync pushes the current quantity to that store", async () => {
    app.erp.setAutoSync("st_tiktok_1", false);
    await app.erp.adjustStock({ sku: SKU, warehouseId: "wh_jkt", mode: "in", qty: 4, note: "" });
    await app.erp.setAutoSync("st_tiktok_1", true);
    expectInvariants(app.db(), app.erp.pushQty);
  });

  it("mapping a listing pushes stock; unmapping keeps it", async () => {
    const unmapped = app.db().listings.find((l) => l.sku === null && l.storeId === "st_shopee_1")!;
    await app.erp.mapListing(unmapped.id, SKU);
    expect(app.db().listings.find((l) => l.id === unmapped.id)!.stock).toBe(app.erp.pushQty(app.db(), SKU));
    await app.erp.mapListing(unmapped.id, null);
    expect(app.db().listings.find((l) => l.id === unmapped.id)!.sku).toBeNull();
    await expect(app.erp.mapListing("nope", SKU)).rejects.toThrow(/tidak ditemukan/);
  });

  it("copyListing creates a synced copy and refuses duplicate SKUs per store", async () => {
    const src = app.db().listings.find((l) => l.storeId === "st_shopee_1" && l.sku === SKU)!;
    await expect(app.erp.copyListing(src.id, "st_tiktok_1")).rejects.toThrow(/sudah punya listing/);
    app.erp.addDemoStore({ channel: "tokopedia", name: "Toko Kedua" });
    const store = app.db().stores.at(-1)!;
    await app.erp.copyListing(src.id, store.id);
    const copy = app.db().listings.find((l) => l.storeId === store.id && l.sku === SKU)!;
    expect(copy.id).not.toBe(src.id);
    expect(copy.stock).toBe(app.erp.pushQty(app.db(), SKU));
    await expect(app.erp.copyListing("nope", store.id)).rejects.toThrow(/tidak ditemukan/);
  });
});
