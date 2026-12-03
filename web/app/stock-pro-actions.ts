"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/app/actions";
import { assertPermission, inSessionTenant, type Access } from "@/lib/auth/access";
import { can, type Permission } from "@/lib/auth/roles";
import { adjustStock, syncStock } from "@/lib/erp";
import * as ds from "@/lib/inventory/dropship";
import * as lc from "@/lib/inventory/landed-costs";
import * as mo from "@/lib/inventory/production";
import * as ps from "@/lib/inventory/product-settings";
import * as so from "@/lib/inventory/stocktake";
import { mutate } from "@/lib/store/snapshot";
import type { BarcodeType, LandedCostKind, LandedCostMethod } from "@/lib/types";

// Server actions for units of measure, lots/expiry, landed costs, reorder rules, dropship, production and
// barcodes. Same contract as app/inventory-actions.ts: session, live role and permission first.

async function run(perm: Permission, fn: (access: Access) => Promise<string> | string): Promise<ActionResult> {
  try {
    const message = await inSessionTenant(() => mutate(async () => fn(await assertPermission(perm))));
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
function int(f: FormData, k: string, { min = 0, label = k } = {}) {
  const raw = str(f, k).replace(/\./g, "");
  const n = Number(raw);
  if (!raw || !Number.isSafeInteger(n) || n < min) throw new Error(`Nilai "${label}" tidak valid`);
  return n;
}
const optInt = (f: FormData, k: string, label = k) => (str(f, k) === "" ? null : int(f, k, { label }));
const author = (a: Access) => a.session.name || a.session.email;

// ---- Product settings ---------------------------------------------------------------------------

export async function savePurchaseUnitsAction(_: ActionResult, f: FormData) {
  return run("products.edit", () => {
    const names = f.getAll("unitName").map(String);
    const factors = f.getAll("unitFactor").map(String);
    const units = names.map((name, i) => ({ name, factor: factors[i]?.trim() ? Number(factors[i]) : 0 }));
    const r = ps.setPurchaseUnits(str(f, "sku"), { unit: str(f, "baseUnit"), units });
    return r.units ? `Satuan disimpan: dasar ${r.unit}, ${r.units} satuan beli` : `Satuan disimpan: semua dalam ${r.unit}`;
  });
}

export async function setTrackLotsAction(_: ActionResult, f: FormData) {
  return run("products.edit", async () => {
    const on = str(f, "on") === "1";
    ps.setTrackLots(str(f, "sku"), on);
    await syncStock([str(f, "sku")]);
    return on ? "Batch & kedaluwarsa dilacak. Stok yang ada masuk lot AWAL tanpa tanggal." : "Pelacakan batch dimatikan";
  });
}

export async function setBarcodeAction(_: ActionResult, f: FormData) {
  return run("products.edit", () => {
    if (str(f, "op") === "generate") {
      const n = ps.generateMissingBarcodes([str(f, "sku")]);
      return n ? "Barcode EAN-13 internal dibuat" : "Produk ini sudah punya barcode";
    }
    const v = ps.setBarcode(str(f, "sku"), str(f, "barcode"), str(f, "barcodeType") as BarcodeType | "");
    return v ? `Barcode ${v.code} disimpan` : "Barcode dihapus";
  });
}

/** Labels page: internal EAN-13 for every selected product without one (Gudang may do this). */
export async function generateBarcodesAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", () => {
    const skus = f.getAll("sku").map(String).filter(Boolean);
    const n = ps.generateMissingBarcodes(skus.length ? skus : undefined);
    return n ? `${n} barcode EAN-13 internal dibuat` : "Semua produk yang dipilih sudah punya barcode";
  });
}

export async function setBarcodePrefixAction(_: ActionResult, f: FormData) {
  return run("products.edit", () => {
    ps.setBarcodePrefix(str(f, "prefix"));
    return "Awalan barcode disimpan";
  });
}

export async function setDropshipAction(_: ActionResult, f: FormData) {
  return run("products.edit", async () => {
    const sku = str(f, "sku");
    if (str(f, "on") !== "1") {
      ds.setDropship(sku, null);
      await syncStock([sku]);
      return "Dropship dimatikan. Stok marketplace kembali mengikuti stok gudang.";
    }
    ds.setDropship(sku, { supplierId: str(f, "supplierId"), qty: int(f, "qty", { label: "Stok dropship" }), source: str(f, "source") === "supplier" ? "supplier" : "manual" });
    await syncStock([sku]);
    return "Dropship disimpan dan stok marketplace disinkronkan";
  });
}

export async function setDropshipQtyAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", async () => {
    const sku = str(f, "sku");
    ds.setDropshipQty(sku, int(f, "qty", { label: "Stok dropship" }), str(f, "source") === "supplier" ? "supplier" : "manual");
    await syncStock([sku]);
    return `Stok dropship ${sku} diperbarui`;
  });
}

/** Rule inputs `min:${sku}|${warehouseId}` and `max:${sku}|${warehouseId}`; both empty removes the rule. */
export async function saveReorderRulesAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", () => {
    const rows: { sku: string; warehouseId: string; min: number | null; max: number | null }[] = [];
    for (const [k] of f.entries()) {
      if (!k.startsWith("min:")) continue;
      const [sku, warehouseId] = k.slice(4).split("|");
      rows.push({ sku, warehouseId, min: optInt(f, k, `Minimum ${sku}`), max: optInt(f, `max:${sku}|${warehouseId}`, `Maksimum ${sku}`) });
    }
    if (!rows.length) throw new Error("Tidak ada aturan untuk disimpan");
    const n = ps.saveReorderRules(rows);
    return n ? `${n} aturan min/max disimpan` : "Aturan min/max dihapus";
  });
}

// ---- Lots ------------------------------------------------------------------------------------------

export async function markLotExpiredAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", async () => {
    const on = str(f, "on") === "1";
    await ps.markLotExpired(str(f, "sku"), str(f, "warehouseId"), str(f, "lotNo"), on);
    return on ? `Lot ${str(f, "lotNo")} ditandai kedaluwarsa dan dikeluarkan dari stok jual` : `Tanda kedaluwarsa lot ${str(f, "lotNo")} dicabut`;
  });
}

export async function writeOffLotAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", async () => {
    const qty = int(f, "qty", { min: 1, label: "Jumlah" });
    await adjustStock({ sku: str(f, "sku"), warehouseId: str(f, "warehouseId"), mode: "out", qty, lotNo: str(f, "lotNo"), note: str(f, "note") || "Buang barang kedaluwarsa" });
    return `${qty} unit lot ${str(f, "lotNo")} dikeluarkan dari stok`;
  });
}

export async function addStocktakeLotAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", () => {
    so.addStocktakeLot(str(f, "id"), str(f, "sku"), str(f, "lotNo"), str(f, "expiry") || null);
    return `Lot ${str(f, "lotNo").toUpperCase()} ditambahkan ke sesi`;
  });
}

// ---- Landed costs ------------------------------------------------------------------------------------

function lcInput(f: FormData): lc.LandedCostInput {
  const kinds = f.getAll("lineKind").map(String);
  const labels = f.getAll("lineLabel").map(String);
  const amounts = f.getAll("lineAmount").map(String);
  return {
    id: str(f, "id") || undefined,
    date: str(f, "date"),
    poIds: f.getAll("poId").map(String),
    method: str(f, "method") as LandedCostMethod,
    lines: kinds.map((kind, i) => {
      const raw = (amounts[i] ?? "").replace(/[.\s]/g, "");
      const amount = raw === "" ? 0 : Number(raw);
      if (raw !== "" && (!Number.isSafeInteger(amount) || amount < 0)) throw new Error("Nominal biaya tidak valid");
      return { kind: kind as LandedCostKind, label: labels[i] ?? "", amount };
    }),
    vendorId: str(f, "vendorId") || null,
    termsDays: str(f, "termsDays") === "" ? undefined : int(f, "termsDays", { label: "Termin" }),
    note: str(f, "note"),
  };
}

export async function saveLandedCostAction(_: ActionResult, f: FormData) {
  let target = "";
  const r = await run("inventory.valuation", (a) => {
    const saved = lc.saveLandedCost(lcInput(f), author(a));
    target = `/landed-costs/${saved.id}`;
    return `${saved.number} disimpan sebagai draft. Periksa alokasinya, lalu posting.`;
  });
  if (r?.ok && target) redirect(target);
  return r;
}

export async function postLandedCostAction(_: ActionResult, f: FormData) {
  return run("inventory.valuation", () => {
    const r = lc.postLandedCost(str(f, "id"));
    return `${r.number} diposting: HPP ${r.skus} SKU diperbarui`;
  });
}

export async function deleteLandedCostAction(_: ActionResult, f: FormData) {
  let ok = false;
  const r = await run("inventory.valuation", () => {
    lc.deleteLandedCostDraft(str(f, "id"));
    ok = true;
    return "Draft dihapus";
  });
  if (r?.ok && ok) redirect("/landed-costs");
  return r;
}

export async function landedCostPaymentAction(_: ActionResult, f: FormData) {
  return run("finance.manage", (a) => {
    if (!can(a.role, "inventory.valuation")) throw new Error("Akses ditolak");
    const n = lc.recordLcPayment(str(f, "id"), { date: str(f, "date"), amount: int(f, "amount", { min: 1, label: "Nominal" }), method: str(f, "method"), reference: str(f, "reference"), note: str(f, "note") }, author(a), str(f, "confirmOverpay") === "1");
    return `Pembayaran ${n} dicatat`;
  });
}

// ---- Dropship ------------------------------------------------------------------------------------

export async function recordDropshipShipmentAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", (a) => {
    const status = ds.recordDropshipShipment(str(f, "poId"), { orderId: str(f, "orderId"), trackingNo: str(f, "trackingNo"), courier: str(f, "courier") }, author(a));
    return status === "received" ? "Resi dicatat. Semua pesanan di PO ini sudah dikirim pemasok." : "Resi dicatat";
  });
}

// ---- Production ------------------------------------------------------------------------------------

function components(f: FormData) {
  const skus = f.getAll("compSku").map(String);
  const qtys = f.getAll("compQty").map(String);
  return skus.map((sku, i) => ({ sku: sku.trim(), qty: Number(qtys[i] ?? "") })).filter((c) => c.sku);
}

export async function saveBomAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", () => {
    const bom = mo.saveBom({ sku: str(f, "sku"), components: components(f), extraCost: int(f, "extraCost", { label: "Biaya tambahan" }), note: str(f, "note") });
    return `Resep ${bom.sku} disimpan`;
  });
}

export async function deleteBomAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", () => {
    mo.deleteBom(str(f, "id"));
    return "Resep dihapus";
  });
}

export async function createProductionAction(_: ActionResult, f: FormData) {
  let target = "";
  const r = await run("inventory.adjust", (a) => {
    const order = mo.createProduction({ bomId: str(f, "bomId"), qty: int(f, "qty", { min: 1, label: "Jumlah" }), warehouseId: str(f, "warehouseId"), note: str(f, "note") }, author(a));
    target = `/production/${order.id}`;
    return `${order.number} dibuat`;
  });
  if (r?.ok && target) redirect(target);
  return r;
}

export async function completeProductionAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", async () => {
    await mo.completeProduction(str(f, "id"), { lotNo: str(f, "lotNo") || undefined, expiry: str(f, "expiry") || undefined });
    return "Produksi selesai: bahan dikurangi, produk jadi masuk stok";
  });
}

export async function cancelProductionAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", () => {
    mo.cancelProduction(str(f, "id"));
    return "Order produksi dibatalkan";
  });
}
