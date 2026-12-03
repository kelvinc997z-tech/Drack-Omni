"use server";

import { revalidatePath } from "next/cache";
import { assertPermission, inSessionTenant } from "@/lib/auth/access";
import type { Permission } from "@/lib/auth/roles";
import * as erp from "@/lib/erp";
import { channelReady, MARKETPLACE_MODE, missingKeys } from "@/lib/marketplaces";
import { checkTiktokKeys } from "@/lib/marketplaces/tiktok";
import { renameTenant } from "@/lib/auth/tenants";
import { readDB, resetDB, writeDB } from "@/lib/db";
import { loadSnapshot, mutate } from "@/lib/store/snapshot";
import type { Channel, OrderStatus } from "@/lib/types";

// Every action goes through run(), which verifies the session first:
// server actions are public POST endpoints, so the proxy redirect alone is not enough.

export type ActionResult = { ok: boolean; message: string } | null;

async function run(fn: () => Promise<string> | string): Promise<ActionResult> {
  try {
    // Signed in and not deactivated; actions of protected areas also call need(perm) first.
    // mutate(): on Cloudflare D1, loads fresh data and saves the changes (lib/store/snapshot.ts).
    const message = await inSessionTenant(() =>
      mutate(async () => {
        await assertPermission();
        return fn();
      }),
    );
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

/**
 * For actions whose work is mostly marketplace API calls (pull orders, arrange shipment, push stock,
 * import listings). In live mode they do not run inside one mutate(): the erp functions call the APIs
 * first and save the results in their own short mutate(), so a version conflict does not repeat API
 * calls and a rotated refresh token is saved even when a later step fails. Demo mode uses run() as before.
 */
async function runMarketplace(perm: Permission, fn: () => Promise<string>): Promise<ActionResult> {
  if (MARKETPLACE_MODE !== "live") {
    return run(async () => {
      await need(perm);
      return fn();
    });
  }
  try {
    const message = await inSessionTenant(async () => {
      await assertPermission(perm);
      await loadSnapshot();
      return fn();
    });
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

/** Role check (lib/auth/roles.ts). Call first inside run() so a forbidden call persists nothing. */
const need = (perm: Permission) => assertPermission(perm);

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
function int(f: FormData, k: string, { min = 0 } = {}) {
  const raw = String(f.get(k) ?? "").trim();
  const n = Number(raw);
  // An empty field must not read as 0 (a blank "set" adjustment would wipe the stock).
  if (raw === "" || !Number.isSafeInteger(n) || n < min) throw new Error(`Nilai "${k}" tidak valid`);
  return n;
}

// ---- Orders ---------------------------------------------------------------

export async function pullOrdersAction(_: ActionResult, f: FormData) {
  return runMarketplace("orders.process", async () => {
    const storeId = str(f, "storeId") || undefined;
    if (MARKETPLACE_MODE === "live" && !erp.syncableStores(readDB()).some((s) => !storeId || s.id === storeId)) {
      throw new Error(storeId ? "Toko ini tidak bisa disinkron: toko demo, token kedaluwarsa, atau kunci API belum diatur" : "Belum ada toko live yang siap disinkron. Hubungkan toko lewat halaman Toko Terhubung.");
    }
    const n = await erp.pullOrders(storeId);
    return `${n} pesanan ditarik dari marketplace`;
  });
}

export async function bulkOrderAction(_: ActionResult, f: FormData) {
  const ids = f.getAll("ids").map(String);
  const op = str(f, "op");
  if (op === "process") {
    return runMarketplace("orders.process", async () => {
      if (!ids.length) throw new Error("Pilih minimal satu pesanan");
      const r = await erp.processOrders(ids);
      const failed = r.filter((x) => x.error);
      if (!r.length) throw new Error("Tidak ada pesanan berstatus \"Perlu Diproses\" yang dipilih");
      return `${r.length - failed.length} pesanan siap kirim${failed.length ? `, ${failed.length} gagal: ${failed[0].error}` : ""}`;
    });
  }
  return run(async () => {
    await need("orders.process");
    if (!ids.length) throw new Error("Pilih minimal satu pesanan");
    const map: Record<string, OrderStatus> = { paid: "to_process", ship: "shipped", complete: "completed", cancel: "cancelled" };
    if (!map[op]) throw new Error("Aksi tidak dikenal");
    await erp.changeOrderStatus(ids, map[op]);
    return "Status pesanan diperbarui";
  });
}

export async function setOrderWarehouseAction(_: ActionResult, f: FormData) {
  return run(async () => {
    await need("orders.process");
    erp.setOrderWarehouse(str(f, "id"), str(f, "warehouseId"));
    return "Gudang pesanan diubah";
  });
}

// ---- Inventory ------------------------------------------------------------

export async function adjustStockAction(_: ActionResult, f: FormData) {
  return run(async () => {
    await need("inventory.adjust");
    const mode = str(f, "mode") as "in" | "out" | "set";
    if (!["in", "out", "set"].includes(mode)) throw new Error("Mode tidak valid");
    await erp.adjustStock({ sku: str(f, "sku"), warehouseId: str(f, "warehouseId"), mode, qty: int(f, "qty"), note: str(f, "note"), lotNo: str(f, "lotNo") || undefined, expiry: str(f, "expiry") || undefined });
    return "Stok diperbarui & disinkronkan";
  });
}

export async function transferStockAction(_: ActionResult, f: FormData) {
  return run(async () => {
    await need("inventory.adjust");
    const from = str(f, "from"), to = str(f, "to");
    if (from === to) throw new Error("Gudang asal dan tujuan harus berbeda");
    await erp.transferStock({ sku: str(f, "sku"), from, to, qty: int(f, "qty", { min: 1 }), lotNo: str(f, "lotNo") || undefined });
    return "Transfer stok berhasil";
  });
}

export async function syncAllStockAction() {
  return runMarketplace("inventory.adjust", async () => {
    const r = await erp.syncStock(undefined, { force: true });
    const failed = r.filter((x) => !x.ok).length;
    return `${r.length - failed} listing disinkronkan${failed ? `, ${failed} gagal` : ""}`;
  });
}

// ---- Products & listings ----------------------------------------------------

export async function saveProductAction(_: ActionResult, f: FormData) {
  return run(async () => {
    await need("products.edit");
    const sku = str(f, "sku").toUpperCase();
    if (!/^[A-Z0-9-]{3,40}$/.test(sku)) throw new Error("SKU hanya boleh huruf, angka, dan tanda minus (3–40 karakter)");
    const name = str(f, "name");
    if (!name) throw new Error("Nama produk wajib diisi");
    const isNew = str(f, "isNew") === "1";
    erp.upsertProduct(
      { sku, name, category: str(f, "category") || "Lainnya", cost: int(f, "cost"), price: int(f, "price"), weightGram: int(f, "weightGram"), emoji: str(f, "emoji") || "📦" },
      isNew,
    );
    return isNew ? `Produk ${sku} dibuat` : `Produk ${sku} disimpan`;
  });
}

export async function mapListingAction(_: ActionResult, f: FormData) {
  return run(async () => {
    await need("products.edit");
    await erp.mapListing(str(f, "listingId"), str(f, "sku") || null);
    return "Mapping disimpan";
  });
}

export async function importListingsAction(_: ActionResult, f: FormData) {
  return runMarketplace("products.edit", async () => {
    const storeId = str(f, "storeId");
    if (!storeId) throw new Error("Pilih toko");
    const r = await erp.importListings(storeId);
    return `Impor selesai: ${r.created} listing baru, ${r.updated} diperbarui, ${r.mapped.length} SKU di-mapping otomatis${r.deactivated ? `, ${r.deactivated} dinonaktifkan` : ""}`;
  });
}

export async function copyListingAction(_: ActionResult, f: FormData) {
  return run(async () => {
    await need("products.edit");
    await erp.copyListing(str(f, "listingId"), str(f, "targetStoreId"));
    return "Listing disalin";
  });
}

export async function toggleListingAction(_: ActionResult, f: FormData) {
  return run(async () => {
    await need("products.edit");
    erp.setListingStatus(str(f, "listingId"), str(f, "status") === "active" ? "active" : "inactive");
    return "Status listing diubah";
  });
}

// ---- Stores & settings ------------------------------------------------------

export async function addStoreAction(_: ActionResult, f: FormData) {
  return run(async () => {
    await need("stores.manage");
    const channel = str(f, "channel") as Channel;
    if (!["shopee", "tiktok", "tokopedia"].includes(channel)) throw new Error("Channel tidak valid");
    const name = str(f, "name");
    if (!name) throw new Error("Nama toko wajib diisi");
    erp.addDemoStore({ channel, name });
    return `Toko "${name}" terhubung`;
  });
}

export async function toggleAutoSyncAction(_: ActionResult, f: FormData) {
  return run(async () => {
    await need("stores.manage");
    const on = str(f, "on") === "1";
    await erp.setAutoSync(str(f, "storeId"), on);
    return on ? "Auto-sync diaktifkan" : "Auto-sync dimatikan";
  });
}

export async function removeStoreAction(_: ActionResult, f: FormData) {
  return run(async () => {
    await need("stores.manage");
    erp.removeStore(str(f, "storeId"));
    return "Toko diputus";
  });
}

export async function setStoreChannelAction(_: ActionResult, f: FormData) {
  return run(async () => {
    await need("stores.manage");
    const channel = str(f, "channel") as Channel;
    erp.setStoreChannel(str(f, "storeId"), channel);
    return `Channel diganti ke ${channel === "tokopedia" ? "Tokopedia" : "TikTok Shop"}`;
  });
}

/** Owner only, with a typed confirmation: never wipes anything by itself. */
export async function wipeDemoDataAction(_: ActionResult, f: FormData) {
  return run(async () => {
    const { role } = await assertPermission("stores.manage");
    if (role !== "owner") throw new Error("Hanya Owner yang boleh menghapus data demo");
    if (str(f, "confirm").toUpperCase() !== "HAPUS DEMO") throw new Error('Ketik "HAPUS DEMO" untuk konfirmasi');
    const r = erp.wipeDemoData();
    return `Data demo dihapus: ${r.stores} toko, ${r.orders} pesanan, ${r.products} produk, ${r.listings} listing`;
  });
}

/** Owner/Admin, any mode: harmless call showing whether TikTok accepts the app key and secret (no shop token needed). */
export async function checkTiktokKeysAction(): Promise<ActionResult> {
  try {
    await inSessionTenant(() => assertPermission("stores.manage"));
    if (!channelReady("tiktok")) throw new Error(`Kunci belum lengkap: ${missingKeys("tiktok").join(", ")}`);
    const r = await checkTiktokKeys();
    if (r.status === "accepted") return { ok: true, message: `Kunci TikTok diterima. Respons uji: ${r.message}` };
    if (r.status === "rejected") return { ok: false, message: `Kunci TikTok ditolak: ${r.message}` };
    return { ok: false, message: `Belum bisa dipastikan. Respons TikTok: ${r.message}` };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

export async function saveSettingsAction(_: ActionResult, f: FormData) {
  return run(async () => {
    await need("settings.manage");
    const pct = int(f, "stockPushPercent");
    if (pct > 100) throw new Error("Persentase maksimal 100");
    await erp.updateSettings({ stockPushPercent: pct, lowStockThreshold: int(f, "lowStockThreshold"), defaultWarehouseId: str(f, "defaultWarehouseId") });
    return "Pengaturan disimpan";
  });
}

/** Owner only: rename the business (tenant registry and the name printed on invoices). */
export async function renameBusinessAction(_: ActionResult, f: FormData) {
  return run(async () => {
    const { role, tenantId } = await assertPermission("settings.manage");
    if (role !== "owner") throw new Error("Hanya Owner yang boleh mengganti nama bisnis");
    const name = renameTenant(tenantId, str(f, "businessName"));
    writeDB((db) => {
      db.settings.businessName = name;
    });
    return `Nama bisnis diganti menjadi "${name}"`;
  });
}

export async function resetDemoAction() {
  return run(async () => {
    await need("settings.manage");
    // The button only exists in demo mode; never re-seed demo data over real stores.
    if (MARKETPLACE_MODE === "live") throw new Error("Reset data demo tidak tersedia di mode live");
    resetDB();
    return "Data demo direset";
  });
}
