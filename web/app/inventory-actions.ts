"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/app/actions";
import { assertPermission, inSessionTenant, type Access } from "@/lib/auth/access";
import { can, type Permission } from "@/lib/auth/roles";
import * as catalog from "@/lib/inventory/catalog";
import { setBins } from "@/lib/inventory/locations";
import * as po from "@/lib/inventory/purchasing";
import * as so from "@/lib/inventory/stocktake";
import { mutate } from "@/lib/store/snapshot";

// Server actions for variants, bundles, purchasing, stocktake and bin locations.
// Same contract as app/actions.ts: every action checks the session and role first.

async function run(perm: Permission, fn: (access: Access) => Promise<string> | string): Promise<ActionResult> {
  try {
    const message = await inSessionTenant(() =>
      mutate(async () => {
        const access = await assertPermission(perm);
        return fn(access);
      }),
    );
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
function int(f: FormData, k: string, { min = 0, label = k } = {}) {
  const raw = f.get(k);
  const n = Number(raw);
  if (raw === null || String(raw).trim() === "" || !Number.isSafeInteger(n) || n < min) throw new Error(`Nilai "${label}" tidak valid`);
  return n;
}
const optInt = (f: FormData, k: string, label = k) => (str(f, k) === "" ? undefined : int(f, k, { label }));
const csv = (s: string) => s.split(",").map((v) => v.trim()).filter(Boolean);

/** Rows of a table form: inputs named `${prefix}${sku}`. */
function bySku(f: FormData, prefix: string) {
  const out: Record<string, string> = {};
  for (const [k, v] of f.entries()) if (k.startsWith(prefix)) out[k.slice(prefix.length)] = String(v).trim();
  return out;
}

function options(f: FormData) {
  return [1, 2, 3].map((i) => ({ name: str(f, `opt${i}Name`), values: csv(str(f, `opt${i}Values`)) }));
}

// ---- Variants & bundles --------------------------------------------------------

export async function createVariantGroupAction(_: ActionResult, f: FormData) {
  let target = "";
  const r = await run("products.edit", () => {
    const { group, created } = catalog.createVariantGroup({
      name: str(f, "name"),
      category: str(f, "category"),
      baseSku: str(f, "baseSku"),
      options: options(f),
      cost: int(f, "cost", { label: "HPP" }),
      price: int(f, "price", { label: "Harga" }),
      weightGram: int(f, "weightGram", { label: "Berat" }),
    });
    target = `/products/groups/${group.id}`;
    return `${created} varian dibuat`;
  });
  if (r?.ok && target) redirect(target);
  return r;
}

export async function updateVariantGroupAction(_: ActionResult, f: FormData) {
  return run("products.edit", () => {
    const r = catalog.updateVariantOptions(str(f, "groupId"), { name: str(f, "name"), options: options(f) });
    return r.created || r.removed ? `${r.created} varian ditambah, ${r.removed} dihapus` : "Opsi varian disimpan";
  });
}

export async function attachVariantAction(_: ActionResult, f: FormData) {
  return run("products.edit", () => {
    const values: Record<string, string> = {};
    for (const [k, v] of f.entries()) if (k.startsWith("val:")) values[k.slice(4)] = String(v);
    catalog.attachVariant(str(f, "groupId"), str(f, "sku"), values);
    return `${str(f, "sku")} dijadikan varian`;
  });
}

export async function detachVariantAction(_: ActionResult, f: FormData) {
  return run("products.edit", () => {
    catalog.detachVariant(str(f, "sku"));
    return `${str(f, "sku")} dilepas dari grup varian`;
  });
}

export async function groupPricingAction(_: ActionResult, f: FormData) {
  return run("products.edit", () => {
    const price = optInt(f, "price", "Harga"), cost = optInt(f, "cost", "HPP");
    if (price === undefined && cost === undefined) throw new Error("Isi harga atau HPP");
    catalog.setGroupPricing(str(f, "groupId"), { price, cost });
    return "Harga semua varian diperbarui";
  });
}

function components(f: FormData) {
  const skus = f.getAll("compSku").map(String);
  const qtys = f.getAll("compQty").map(String);
  return skus
    .map((sku, i) => ({ sku: sku.trim(), qty: Number(qtys[i] ?? "") }))
    .filter((c) => c.sku);
}

export async function createBundleAction(_: ActionResult, f: FormData) {
  let target = "";
  const r = await run("products.edit", async () => {
    const sku = str(f, "sku").toUpperCase();
    if (!catalog.SKU_PATTERN.test(sku)) throw new Error("SKU hanya boleh huruf, angka, dan tanda minus (3–40 karakter)");
    await catalog.createBundle({ sku, name: str(f, "name"), category: str(f, "category"), price: int(f, "price", { label: "Harga" }), components: components(f) });
    target = `/products/${encodeURIComponent(sku)}`;
    return `Bundle ${sku} dibuat`;
  });
  if (r?.ok && target) redirect(target);
  return r;
}

export async function updateBundleAction(_: ActionResult, f: FormData) {
  return run("products.edit", async () => {
    await catalog.updateBundle(str(f, "sku"), components(f));
    return "Komponen bundle disimpan & stok disinkronkan";
  });
}

// ---- Purchasing ------------------------------------------------------------------

/** Optional text field: undefined when the form does not carry it (the stored value is kept). */
const opt = (f: FormData, k: string) => (f.has(k) ? str(f, k) : undefined);

export async function saveSupplierAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", ({ role }) => {
    // Bank details are payment data: only roles that manage finance may change them.
    const money = can(role, "finance.manage");
    const s = po.saveSupplier({
      id: str(f, "id") || undefined,
      name: str(f, "name"),
      contact: str(f, "contact"),
      phone: str(f, "phone"),
      email: str(f, "email"),
      leadTimeDays: int(f, "leadTimeDays", { label: "Lead time" }),
      note: str(f, "note"),
      skus: f.has("skusShown") ? f.getAll("skus").map(String) : undefined,
      address: opt(f, "address"),
      city: opt(f, "city"),
      whatsapp: opt(f, "whatsapp"),
      npwp: opt(f, "npwp"),
      paymentTermsDays: f.has("paymentTermsDays") ? int(f, "paymentTermsDays", { label: "Termin pembayaran" }) : undefined,
      ...(money ? { bankName: opt(f, "bankName"), bankAccount: opt(f, "bankAccount"), bankHolder: opt(f, "bankHolder") } : {}),
    });
    return str(f, "id") ? `Pemasok ${s.name} disimpan` : `Pemasok ${s.name} ditambahkan`;
  });
}

/** Price-list table: `price:${sku}` (empty removes the entry) and `moq:${sku}`. */
export async function saveSupplierPricesAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", () => {
    const price = bySku(f, "price:"), moq = bySku(f, "moq:");
    const rows = Object.keys(price).map((sku) => ({
      sku,
      unitCost: price[sku] === "" ? null : int(f, `price:${sku}`, { label: `Harga ${sku}` }),
      minQty: moq[sku] ? int(f, `moq:${sku}`, { min: 1, label: `Minimal order ${sku}` }) : undefined,
    }));
    const n = po.saveSupplierPrices(str(f, "id"), rows);
    return n ? `${n} harga diperbarui` : "Tidak ada perubahan";
  });
}

export async function addSupplierPriceAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", () => {
    const sku = str(f, "sku");
    if (!sku) throw new Error("Pilih produk");
    po.setSupplierPrice(str(f, "id"), sku, int(f, "unitCost", { label: "Harga" }), optInt(f, "minQty", "Minimal order"));
    return `Harga ${sku} disimpan`;
  });
}

/** WhatsApp / email button on the PO page: marks the PO as sent to the supplier. */
export async function markPoSentAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", () => {
    const via = str(f, "via");
    if (via !== "whatsapp" && via !== "email") throw new Error("Cara kirim tidak dikenal");
    po.markPoSent(str(f, "id"), via);
    return via === "whatsapp" ? "PO ditandai terkirim via WhatsApp" : "PO ditandai terkirim via email";
  });
}

export async function createPurchaseOrderAction(_: ActionResult, f: FormData) {
  let target = "";
  const r = await run("inventory.adjust", ({ session, role }) => {
    const order = po.createPurchaseOrder({ supplierId: str(f, "supplierId"), warehouseId: str(f, "warehouseId"), note: str(f, "note"), lines: [], createdBy: { userId: session.userId, name: session.name || session.email, role } });
    target = `/purchasing/${order.id}`;
    return `${order.number} dibuat`;
  });
  if (r?.ok && target) redirect(target);
  return r;
}

export async function addPoLineAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", () => {
    const savePrice = f.get("savePrice") === "1";
    po.addPoLine(str(f, "id"), { sku: str(f, "sku"), qty: int(f, "qty", { min: 1, label: "Jumlah" }), unitCost: optInt(f, "unitCost", "Harga beli"), savePrice, uom: str(f, "uom") || null });
    return savePrice ? "Barang ditambahkan, harga disimpan ke daftar harga pemasok" : "Barang ditambahkan";
  });
}

export async function saveDraftAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", () => {
    const qty = bySku(f, "qty:"), cost = bySku(f, "cost:"), uom = bySku(f, "uom:");
    // Quantity and price are in the line's purchase unit when it has one (lib/inventory/uom.ts).
    const lines = Object.keys(qty).map((sku) => ({ sku, qty: int(f, `qty:${sku}`, { label: `Jumlah ${sku}` }), unitCost: Number(cost[sku] ?? 0), uom: uom[sku] || null }));
    for (const l of lines) if (!Number.isInteger(l.unitCost) || l.unitCost < 0) throw new Error(`Harga beli ${l.sku} tidak valid`);
    const savePrices = f.getAll("savePrice").map(String);
    const reprice = f.get("reprice") === "1";
    po.updateDraft(str(f, "id"), { supplierId: str(f, "supplierId"), warehouseId: str(f, "warehouseId"), note: str(f, "note"), lines, reprice, savePrices });
    return reprice ? "Draft PO disimpan, harga diisi ulang dari pemasok" : savePrices.length ? `Draft PO disimpan, ${savePrices.length} harga masuk daftar harga` : "Draft PO disimpan";
  });
}

export async function poStatusAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", () => {
    const id = str(f, "id");
    if (str(f, "op") === "place") {
      const sent = f.get("sent") === "1";
      po.placePurchaseOrder(id, { sent });
      return sent ? "PO dipesan dan ditandai sudah dikirim ke pemasok" : "PO dipesan. Kirim ke pemasok lewat WhatsApp, email, atau cetak.";
    }
    if (str(f, "op") === "cancel") return po.cancelPurchaseOrder(id) === "cancelled" ? "PO dibatalkan" : "PO ditutup, sisa barang tidak ditunggu lagi";
    throw new Error("Aksi tidak dikenal");
  });
}

export async function receivePoAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", async () => {
    // Base units: packs × pack size (rcvu:, lines bought per karton) + loose units (rcv:). Lots: lot:, exp:.
    const rcv = bySku(f, "rcv:"), packs = bySku(f, "rcvu:"), factor = bySku(f, "fac:"), lot = bySku(f, "lot:"), exp = bySku(f, "exp:");
    const skus = [...new Set([...Object.keys(rcv), ...Object.keys(packs)])];
    const lines = skus
      .filter((sku) => (rcv[sku] ?? "") !== "" || (packs[sku] ?? "") !== "")
      .map((sku) => ({
        sku,
        qty: (packs[sku] ? int(f, `rcvu:${sku}`, { label: `Diterima ${sku}` }) * Math.max(1, Number(factor[sku]) || 1) : 0) + (rcv[sku] ? int(f, `rcv:${sku}`, { label: `Diterima ${sku}` }) : 0),
        ...(sku in lot ? { lotNo: lot[sku], expiry: exp[sku] || null } : {}),
      }));
    await po.receivePurchaseOrder(str(f, "id"), { warehouseId: str(f, "warehouseId"), note: str(f, "note"), lines });
    const n = lines.reduce((a, l) => a + l.qty, 0);
    return `${n} unit diterima & stok disinkronkan`;
  });
}

export async function poFromSuggestionsAction(_: ActionResult, f: FormData) {
  let target = "";
  const r = await run("inventory.adjust", ({ session, role }) => {
    const picked = new Set(f.getAll("pick").map(String));
    const picks = [...picked].map((sku) => ({ sku, qty: int(f, `qty:${sku}`, { label: `Jumlah ${sku}` }), supplierId: str(f, `sup:${sku}`) }));
    const made = po.createPosFromSuggestions(picks, str(f, "warehouseId"), { userId: session.userId, name: session.name || session.email, role });
    target = made.length === 1 ? `/purchasing/${made[0].id}` : "/purchasing?status=draft";
    return `${made.length} PO draft dibuat: ${made.map((p) => p.number).join(", ")}`;
  });
  if (r?.ok && target) redirect(target);
  return r;
}

// ---- Stocktake ---------------------------------------------------------------------

export async function createStocktakeAction(_: ActionResult, f: FormData) {
  let target = "";
  const r = await run("inventory.adjust", () => {
    const scope = str(f, "scope");
    const skus = scope === "selected" ? f.getAll("skus").map(String) : undefined;
    if (scope === "selected" && !skus?.length) throw new Error("Pilih minimal satu SKU");
    const st = so.createStocktake({ warehouseId: str(f, "warehouseId"), skus, note: str(f, "note") });
    target = `/stocktake/${st.id}`;
    return `Sesi ${st.number} dibuat`;
  });
  if (r?.ok && target) redirect(target);
  return r;
}

export async function saveCountsAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", () => {
    const raw = bySku(f, "count:");
    const counts: Record<string, number | null> = {};
    for (const [sku, v] of Object.entries(raw)) {
      if (v === "") counts[sku] = null;
      else {
        const n = Number(v);
        if (!Number.isInteger(n) || n < 0) throw new Error(`Hitungan ${sku} tidak valid`);
        counts[sku] = n;
      }
    }
    so.saveCounts(str(f, "id"), counts);
    return "Hitungan disimpan";
  });
}

export async function scanCountAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", () => {
    const code = str(f, "code");
    if (!code) throw new Error("Scan atau ketik SKU/barcode");
    const r = so.scanCount(str(f, "id"), code, int(f, "qty", { min: 1, label: "Jumlah" }));
    return `${r.sku}: ${r.counted}`;
  });
}

export async function postStocktakeAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", async () => {
    const n = await so.postStocktake(str(f, "id"));
    return n ? `${n} SKU disesuaikan & disinkronkan` : "Diposting, tidak ada selisih";
  });
}

export async function cancelStocktakeAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", () => {
    so.cancelStocktake(str(f, "id"));
    return "Sesi dibatalkan";
  });
}

// ---- Bin locations -------------------------------------------------------------------

export async function saveBinsAction(_: ActionResult, f: FormData) {
  return run("inventory.adjust", () => {
    const n = setBins(str(f, "warehouseId"), bySku(f, "bin:"));
    return n ? `${n} lokasi rak diperbarui` : "Tidak ada perubahan";
  });
}
