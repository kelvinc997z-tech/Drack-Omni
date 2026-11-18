import "server-only";
import { newId, writeDB } from "../db";
import { syncStock } from "../erp";
import type { BundleComponent, DB, Product, VariantGroup } from "../types";
import { assertComponents } from "./bundles";
import { refreshBundleCosts, requireInt, stockRow } from "./ledger";
import { variantGroupsOf } from "./store";

// Variants and bundles. A variant is an ordinary sellable Product (own SKU, own stock)
// that points at a VariantGroup holding the option names/values. A bundle is a Product
// with a `bundle` component list and no stock rows (see bundles.ts).

export const SKU_PATTERN = /^[A-Z0-9-]{3,40}$/;

export type OptionInput = { name: string; values: string[] };

function cleanOptions(options: OptionInput[]) {
  const out = options
    .map((o) => ({ name: o.name.trim(), values: [...new Set(o.values.map((v) => v.trim()).filter(Boolean))] }))
    .filter((o) => o.name || o.values.length);
  if (!out.length) throw new Error("Isi minimal satu opsi varian (mis. Ukuran: S, M, L)");
  if (out.length > 3) throw new Error("Maksimal 3 opsi varian");
  for (const o of out) {
    if (!o.name) throw new Error("Setiap opsi butuh nama (mis. Ukuran, Warna)");
    if (!o.values.length) throw new Error(`Opsi "${o.name}" belum punya nilai`);
  }
  if (new Set(out.map((o) => o.name.toLowerCase())).size !== out.length) throw new Error("Nama opsi tidak boleh sama");
  return out;
}

/** Every combination of option values, in option order. */
export function combinations(options: OptionInput[]): string[][] {
  return options.reduce<string[][]>((acc, o) => acc.flatMap((combo) => o.values.map((v) => [...combo, v])), [[]]);
}

const skuPart = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, 8) || "X";

export function variantSku(baseSku: string, values: string[]) {
  return [baseSku, ...values.map(skuPart)].join("-");
}

export function variantName(groupName: string, values: string[]) {
  return `${groupName} - ${values.join(" / ")}`;
}

/** Values of a variant in the group's option order (undefined when an option is missing). */
export function valuesOf(group: VariantGroup, p: Product) {
  return group.options.map((o) => p.options?.[o.name]);
}

const comboKey = (values: (string | undefined)[]) => values.map((v) => (v ?? "").toLowerCase()).join("\u0000");

function newProduct(db: DB, p: Omit<Product, "createdAt">) {
  if (!SKU_PATTERN.test(p.sku)) throw new Error(`SKU ${p.sku} tidak valid (huruf, angka, minus, 3–40 karakter)`);
  if (db.products.some((x) => x.sku === p.sku)) throw new Error(`SKU ${p.sku} sudah ada`);
  db.products.push({ ...p, createdAt: new Date().toISOString() });
  if (!p.bundle) for (const w of db.warehouses) stockRow(db, p.sku, w.id);
}

export function createVariantGroup(input: { name: string; category: string; baseSku: string; options: OptionInput[]; cost: number; price: number; weightGram: number }) {
  return writeDB((db) => {
    const name = input.name.trim();
    if (!name) throw new Error("Nama produk wajib diisi");
    const baseSku = input.baseSku.trim().toUpperCase();
    if (!SKU_PATTERN.test(baseSku)) throw new Error("SKU induk hanya boleh huruf, angka, dan tanda minus (3–40 karakter)");
    requireInt(input.cost, 0, "HPP");
    requireInt(input.price, 0, "Harga");
    requireInt(input.weightGram, 0, "Berat");
    const options = cleanOptions(input.options);
    const combos = combinations(options);
    if (combos.length > 100) throw new Error("Maksimal 100 kombinasi varian per produk");
    const group: VariantGroup = { id: newId("vg"), name, category: input.category.trim() || "Lainnya", baseSku, options, createdAt: new Date().toISOString() };
    for (const values of combos) {
      newProduct(db, {
        sku: variantSku(baseSku, values),
        name: variantName(name, values),
        category: group.category,
        cost: input.cost,
        price: input.price,
        weightGram: input.weightGram,
        emoji: "📦",
        groupId: group.id,
        options: Object.fromEntries(options.map((o, i) => [o.name, values[i]])),
      });
    }
    variantGroupsOf(db).push(group);
    return { group, created: combos.length };
  });
}

/**
 * Change a group's options. Options are matched by position: a changed name renames the
 * option on every variant. Added values create the missing SKUs (price and cost copied from
 * the first variant); variants whose value was removed are deleted only when they have no
 * stock, listing or order history, otherwise the change is refused.
 */
export function updateVariantOptions(groupId: string, input: { name?: string; options: OptionInput[] }) {
  return writeDB((db) => {
    const group = variantGroupsOf(db).find((g) => g.id === groupId);
    if (!group) throw new Error("Grup varian tidak ditemukan");
    const options = cleanOptions(input.options);
    if (options.length !== group.options.length) throw new Error("Jumlah opsi tidak bisa diubah setelah varian dibuat; ubah nilainya saja");
    const members = db.products.filter((p) => p.groupId === groupId);

    // Rename options and the group.
    options.forEach((o, i) => {
      const old = group.options[i].name;
      if (old === o.name) return;
      for (const p of members) if (p.options && old in p.options) {
        p.options[o.name] = p.options[old];
        delete p.options[old];
      }
    });
    const newName = input.name?.trim();
    if (newName && newName !== group.name) {
      for (const p of members) {
        const vals = options.map((o) => p.options?.[o.name]);
        if (vals.every(Boolean)) p.name = variantName(newName, vals as string[]);
      }
      group.name = newName;
    }

    const wanted = new Set(combinations(options).map(comboKey));
    const existing = new Map(members.map((p) => [comboKey(options.map((o) => p.options?.[o.name])), p]));
    const removed = members.filter((p) => !wanted.has(comboKey(options.map((o) => p.options?.[o.name]))));
    for (const p of removed) {
      const hasStock = db.stock.some((s) => s.sku === p.sku && (s.onHand !== 0 || s.reserved !== 0));
      const used = hasStock || db.listings.some((l) => l.sku === p.sku) || db.orders.some((o) => o.items.some((i) => i.sku === p.sku)) || db.products.some((b) => b.bundle?.some((c) => c.sku === p.sku))
        || (db.purchaseOrders ?? []).some((po) => po.lines.some((l) => l.sku === p.sku))
        || (db.stocktakes ?? []).some((st) => st.status === "counting" && st.lines.some((l) => l.sku === p.sku));
      if (used) throw new Error(`Varian ${p.sku} masih punya stok, listing, pesanan, PO, sesi opname, atau dipakai bundle; tidak bisa dihapus. Lepas dari grup jika perlu.`);
    }
    const removedSkus = new Set(removed.map((p) => p.sku));
    db.products = db.products.filter((p) => !removedSkus.has(p.sku));
    db.stock = db.stock.filter((s) => !removedSkus.has(s.sku));
    if (db.bins) db.bins = db.bins.filter((b) => !removedSkus.has(b.sku));
    for (const sup of db.suppliers ?? []) sup.skus = sup.skus.filter((s) => !removedSkus.has(s));

    const template = members.find((p) => !removedSkus.has(p.sku)) ?? members[0];
    let created = 0;
    for (const values of combinations(options)) {
      if (existing.has(comboKey(values))) continue;
      newProduct(db, {
        sku: variantSku(group.baseSku, values),
        name: variantName(group.name, values),
        category: group.category,
        cost: template?.cost ?? 0,
        price: template?.price ?? 0,
        weightGram: template?.weightGram ?? 0,
        emoji: "📦",
        groupId,
        options: Object.fromEntries(options.map((o, i) => [o.name, values[i]])),
      });
      created++;
    }
    group.options = options;
    return { created, removed: removed.length };
  });
}

/** Attach an existing single SKU to a group as the variant with the given values. */
export function attachVariant(groupId: string, sku: string, values: Record<string, string>) {
  writeDB((db) => {
    const group = variantGroupsOf(db).find((g) => g.id === groupId);
    if (!group) throw new Error("Grup varian tidak ditemukan");
    const p = db.products.find((x) => x.sku === sku);
    if (!p) throw new Error(`SKU "${sku}" tidak ditemukan`);
    if (p.bundle?.length) throw new Error("Bundle tidak bisa dijadikan varian");
    if (p.groupId) throw new Error(`${sku} sudah menjadi varian produk lain`);
    const vals = group.options.map((o) => values[o.name]?.trim());
    group.options.forEach((o, i) => {
      if (!vals[i] || !o.values.includes(vals[i]!)) throw new Error(`Pilih nilai ${o.name} yang ada di daftar opsi`);
    });
    const key = comboKey(vals);
    if (db.products.some((x) => x.groupId === groupId && comboKey(valuesOf(group, x)) === key)) throw new Error(`Kombinasi ${vals.join(" / ")} sudah punya SKU`);
    p.groupId = groupId;
    p.options = Object.fromEntries(group.options.map((o, i) => [o.name, vals[i]!]));
  });
}

/** Detach a variant: it stays as a normal single-SKU product with its stock and listings. */
export function detachVariant(sku: string) {
  writeDB((db) => {
    const p = db.products.find((x) => x.sku === sku);
    if (!p?.groupId) throw new Error("SKU ini bukan varian");
    delete p.groupId;
    delete p.options;
  });
}

/** Apply the same price/cost to every variant of a group (only the fields given). */
export function setGroupPricing(groupId: string, input: { price?: number; cost?: number }) {
  writeDB((db) => {
    const members = db.products.filter((p) => p.groupId === groupId);
    if (!members.length) throw new Error("Grup varian tidak ditemukan");
    for (const p of members) {
      if (input.price !== undefined) p.price = requireInt(input.price, 0, "Harga");
      if (input.cost !== undefined) p.cost = requireInt(input.cost, 0, "HPP");
    }
    refreshBundleCosts(db);
  });
}

// ---- Bundles ----------------------------------------------------------------

export async function createBundle(input: { sku: string; name: string; category: string; price: number; components: BundleComponent[] }) {
  const sku = input.sku.trim().toUpperCase();
  writeDB((db) => {
    if (!input.name.trim()) throw new Error("Nama bundle wajib diisi");
    requireInt(input.price, 0, "Harga");
    assertComponents(db, sku, input.components);
    const comps = input.components.map((c) => ({ sku: c.sku, qty: c.qty }));
    newProduct(db, {
      sku,
      name: input.name.trim(),
      category: input.category.trim() || "Bundle",
      cost: 0,
      price: input.price,
      weightGram: comps.reduce((a, c) => a + (db.products.find((p) => p.sku === c.sku)?.weightGram ?? 0) * c.qty, 0),
      emoji: "📦",
      bundle: comps,
    });
    refreshBundleCosts(db);
  });
  await syncStock([sku]);
  return sku;
}

/**
 * Replace a bundle's components. Orders that already reserved the bundle keep the
 * composition frozen on their items, so the stock invariant is unaffected.
 */
export async function updateBundle(sku: string, components: BundleComponent[]) {
  writeDB((db) => {
    const p = db.products.find((x) => x.sku === sku);
    if (!p?.bundle) throw new Error(`${sku} bukan bundle`);
    assertComponents(db, sku, components);
    p.bundle = components.map((c) => ({ sku: c.sku, qty: c.qty }));
    p.weightGram = p.bundle.reduce((a, c) => a + (db.products.find((x) => x.sku === c.sku)?.weightGram ?? 0) * c.qty, 0);
    refreshBundleCosts(db);
  });
  await syncStock([sku]);
}
