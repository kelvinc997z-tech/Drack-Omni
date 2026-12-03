import { dayKey } from "../format";
import type { DB, PurchaseOrder, Supplier, SupplierPayment, VariantGroup } from "../types";
import { gtinCheckDigit } from "./barcodes";
import { bundleStock } from "./bundles";
import { withAdvancedInventory } from "./seed-advanced";

// Demo data for variants, bundles, suppliers, purchase orders, stocktake and bins.
// Applied to the finished seed (lib/seed.ts → buildSeed), deterministic.

const DAY = 86400 * 1000;

function poNumber(at: number, seq: number) {
  const d = new Date(at);
  return `PO-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}-${String(seq).padStart(4, "0")}`;
}

export function withInventory(now: Date, db: DB): DB {
  const t = now.getTime();
  const iso = (ms: number) => new Date(ms).toISOString();
  const has = (sku: string) => db.products.some((p) => p.sku === sku);
  const product = (sku: string) => db.products.find((p) => p.sku === sku);

  // Barcodes (fictional EAN-13 with a valid check digit) for scanning and labels.
  db.products.forEach((p, i) => {
    const body = `899${String(700000000 + i * 1337).padStart(9, "0")}`;
    p.barcode ??= body + gtinCheckDigit(body);
  });

  // Variant groups over existing SKUs.
  const groups: VariantGroup[] = [];
  const group = (id: string, name: string, category: string, baseSku: string, options: VariantGroup["options"], members: [string, Record<string, string>][]) => {
    if (!members.every(([s]) => has(s))) return;
    groups.push({ id, name, category, baseSku, options, createdAt: iso(t - 60 * DAY) });
    for (const [sku, opts] of members) Object.assign(product(sku)!, { groupId: id, options: opts });
  };
  group("vg_kemeja_oxford", "Kemeja Oxford Putih", "Fashion Pria", "KMJ-OXF-PTH", [{ name: "Ukuran", values: ["M", "L"] }], [
    ["KMJ-OXF-PTH-M", { Ukuran: "M" }],
    ["KMJ-OXF-PTH-L", { Ukuran: "L" }],
  ]);
  group("vg_kaos_basic", "Kaos Basic Cotton", "Fashion Pria", "KAO-BSC", [{ name: "Warna", values: ["Hitam", "Navy"] }, { name: "Ukuran", values: ["L"] }], [
    ["KAO-BSC-HTM-L", { Warna: "Hitam", Ukuran: "L" }],
    ["KAO-BSC-NAV-L", { Warna: "Navy", Ukuran: "L" }],
  ]);

  // Bundle: two basic tees, sold on TikTok Shop.
  if (has("KAO-BSC-HTM-L") && has("KAO-BSC-NAV-L") && !has("BDL-KAO-HTM-NAV")) {
    const comps = [{ sku: "KAO-BSC-HTM-L", qty: 1 }, { sku: "KAO-BSC-NAV-L", qty: 1 }];
    db.products.push({
      sku: "BDL-KAO-HTM-NAV",
      name: "Paket Kaos Basic Isi 2 (Hitam + Navy) - L",
      category: "Bundle",
      cost: comps.reduce((a, c) => a + product(c.sku)!.cost * c.qty, 0),
      price: 109000,
      weightGram: comps.reduce((a, c) => a + product(c.sku)!.weightGram * c.qty, 0),
      emoji: "📦",
      createdAt: iso(t - 20 * DAY),
      bundle: comps,
    });
    if (db.stores.some((s) => s.id === "st_tiktok_1")) {
      db.listings.push({ id: "ls_bdl_1", storeId: "st_tiktok_1", sku: "BDL-KAO-HTM-NAV", externalItemId: "1729000009993", title: "Paket Hemat Kaos Basic Isi 2 Hitam + Navy", price: 107000, stock: 0, status: "active", lastSyncedAt: null });
    }
  }

  // Suppliers with profile, payment terms and price lists. Prices differ between suppliers so the
  // comparison has something to show: Sinar Busana undercuts the preferred source on basic tees,
  // Benang Sejahtera undercuts Rupa Aksesori on the tote bag.
  const price = (sku: string, unitCost: number, daysAgo: number, minQty?: number) => ({ sku, unitCost, updatedAt: iso(t - daysAgo * DAY), ...(minQty ? { minQty } : {}) });
  const suppliers: Supplier[] = [
    { id: "sup_tekstil", name: "CV Benang Sejahtera", contact: "Pak Darmawan", phone: "0812-2201-4410", email: "order@benangsejahtera.example", leadTimeDays: 7, skus: ["KMJ-OXF-PTH-M", "KMJ-OXF-PTH-L", "KAO-BSC-HTM-L", "KAO-BSC-NAV-L", "HDY-ZIP-ABU-XL", "CLN-CHINO-KRM-32"], note: "Minimal order 24 pcs per artikel.", createdAt: iso(t - 90 * DAY),
      address: "Jl. Cigondewah Raya No. 18", city: "Bandung", bankName: "BCA", bankAccount: "1234567890", bankHolder: "CV Benang Sejahtera", npwp: "012345678901000", paymentTermsDays: 30, whatsapp: "0812-2201-4410",
      prices: [price("KAO-BSC-HTM-L", 28000, 40, 24), price("KAO-BSC-NAV-L", 28000, 40, 24), price("KMJ-OXF-PTH-M", 64000, 40, 24), price("KMJ-OXF-PTH-L", 64000, 40, 24), price("HDY-ZIP-ABU-XL", 92000, 40, 12), price("TAS-TOTE-CNV", 29500, 15, 50)] },
    { id: "sup_muslim", name: "Konveksi Sinar Busana", contact: "Bu Halimah", phone: "0857-3302-1188", email: "", leadTimeDays: 5, skus: ["GMS-RAYON-SAGE", "HIJ-VOAL-MOCCA"], note: "Pembayaran DP 50%.", createdAt: iso(t - 90 * DAY),
      address: "Pasar Tanah Abang Blok A Lt. 3 No. 21", city: "Jakarta Pusat", bankName: "BRI", bankAccount: "002101000123301", bankHolder: "Halimah", paymentTermsDays: 0, whatsapp: "0857-3302-1188",
      prices: [price("GMS-RAYON-SAGE", 85000, 30), price("HIJ-VOAL-MOCCA", 17500, 30, 60), price("KAO-BSC-HTM-L", 26500, 10, 48), price("KAO-BSC-NAV-L", 26500, 10, 48)] },
    { id: "sup_sepatu", name: "PT Jejak Langkah Footwear", contact: "Rina (sales)", phone: "021-555-0192", email: "sales@jejaklangkah.example", leadTimeDays: 14, skus: ["SPT-SNK-PTH-42"], note: "", createdAt: iso(t - 90 * DAY),
      address: "Kawasan Industri Pulogadung Blok C-7", city: "Jakarta Timur", bankName: "Mandiri", bankAccount: "1240009876543", bankHolder: "PT Jejak Langkah Footwear", npwp: "0123456789012345", paymentTermsDays: 30, whatsapp: "0811-9000-192",
      prices: [price("SPT-SNK-PTH-42", 140000, 60, 12)] },
    { id: "sup_aksesori", name: "UD Rupa Aksesori", contact: "Koh Hendra", phone: "0813-8800-2290", email: "", leadTimeDays: 4, skus: ["TAS-TOTE-CNV", "TOP-BUCKET-HTM", "KOS-ANKLE-3P", "DMP-KULIT-CKL", "JAM-ANLG-SLV"], note: "Grosir Pasar Pagi, Jakarta.", createdAt: iso(t - 90 * DAY),
      address: "Pasar Pagi Mangga Dua Lt. 2 Blok B No. 9", city: "Jakarta Utara", bankName: "BCA", bankAccount: "5270111222", bankHolder: "Hendra Wijaya", paymentTermsDays: 14, whatsapp: "0813-8800-2290",
      prices: [price("TAS-TOTE-CNV", 31000, 45), price("TOP-BUCKET-HTM", 19500, 45), price("KOS-ANKLE-3P", 11500, 45, 36), price("DMP-KULIT-CKL", 54000, 45), price("JAM-ANLG-SLV", 108000, 45, 5), price("HIJ-VOAL-MOCCA", 18500, 45)] },
].map((s) => ({ ...s, skus: s.skus.filter(has), prices: s.prices?.filter((p) => has(p.sku)) }));

  // Purchase orders: one received, one partial (receipt booked into stock), one ordered, one draft.
  const pos: PurchaseOrder[] = [];
  const stockIn = (sku: string, wh: string, qty: number, at: number, note: string) => {
    const r = db.stock.find((s) => s.sku === sku && s.warehouseId === wh);
    if (!r) return false;
    r.onHand += qty;
    db.movements.push({ id: `mv_po_${db.movements.length + 1}`, at: iso(at), sku, warehouseId: wh, delta: qty, reason: "purchase_in", note });
    return true;
  };
  if (has("GMS-RAYON-SAGE")) {
    const at = t - 20 * DAY;
    const number = poNumber(t - 23 * DAY, 1);
    stockIn("GMS-RAYON-SAGE", "wh_jkt", 30, at, `Terima ${number}`);
    pos.push({ id: "po_seed_1", number, supplierId: "sup_muslim", warehouseId: "wh_jkt", status: "received", createdAt: iso(t - 23 * DAY), orderedAt: iso(t - 23 * DAY), expectedAt: iso(t - 18 * DAY), closedAt: iso(at), note: "", lines: [{ sku: "GMS-RAYON-SAGE", qty: 30, unitCost: 85000, receivedQty: 30 }], receipts: [{ id: "rcv_seed_1", at: iso(at), warehouseId: "wh_jkt", note: "", lines: [{ sku: "GMS-RAYON-SAGE", qty: 30, unitCost: 85000 }] }] });
  }
  if (has("KAO-BSC-HTM-L") && has("KAO-BSC-NAV-L")) {
    const at = t - 2 * DAY;
    const number = poNumber(t - 6 * DAY, 2);
    stockIn("KAO-BSC-HTM-L", "wh_jkt", 40, at, `Terima ${number}: kiriman pertama`);
    pos.push({ id: "po_seed_2", number, supplierId: "sup_tekstil", warehouseId: "wh_jkt", status: "partial", createdAt: iso(t - 6 * DAY), orderedAt: iso(t - 6 * DAY), expectedAt: iso(t + DAY), closedAt: null, note: "Navy menyusul", lines: [{ sku: "KAO-BSC-HTM-L", qty: 60, unitCost: 28000, receivedQty: 40 }, { sku: "KAO-BSC-NAV-L", qty: 60, unitCost: 28000, receivedQty: 0 }], receipts: [{ id: "rcv_seed_2", at: iso(at), warehouseId: "wh_jkt", note: "kiriman pertama", lines: [{ sku: "KAO-BSC-HTM-L", qty: 40, unitCost: 28000 }] }] });
  }
  if (has("SPT-SNK-PTH-42")) {
    pos.push({ id: "po_seed_3", number: poNumber(t - 2 * DAY, 3), supplierId: "sup_sepatu", warehouseId: "wh_jkt", status: "ordered", createdAt: iso(t - 2 * DAY), orderedAt: iso(t - 2 * DAY), expectedAt: iso(t + 12 * DAY), closedAt: null, note: "", lines: [{ sku: "SPT-SNK-PTH-42", qty: 24, unitCost: 140000, receivedQty: 0 }], receipts: [] });
  }
  if (has("JAM-ANLG-SLV")) {
    pos.push({ id: "po_seed_4", number: poNumber(t, 4), supplierId: "sup_aksesori", warehouseId: "wh_jkt", status: "draft", createdAt: iso(t - 3600 * 1000), orderedAt: null, expectedAt: null, closedAt: null, note: "", lines: [{ sku: "JAM-ANLG-SLV", qty: 10, unitCost: 110000, receivedQty: 0 }], receipts: [] });
  }

  // Older POs from Rupa Aksesori: one paid and on time, one received late and still unpaid past its
  // 14-day terms (the overdue payable on the Hutang pemasok page).
  if (has("TAS-TOTE-CNV") && has("TOP-BUCKET-HTM")) {
    const at6 = t - 66 * DAY;
    const n6 = poNumber(t - 70 * DAY, 6);
    stockIn("TOP-BUCKET-HTM", "wh_jkt", 24, at6, `Terima ${n6}`);
    pos.push({ id: "po_seed_6", number: n6, supplierId: "sup_aksesori", warehouseId: "wh_jkt", status: "received", createdAt: iso(t - 70 * DAY), orderedAt: iso(t - 70 * DAY), expectedAt: iso(t - 66 * DAY), closedAt: iso(at6), note: "", termsDays: 14, lines: [{ sku: "TOP-BUCKET-HTM", qty: 24, unitCost: 19500, receivedQty: 24 }], receipts: [{ id: "rcv_seed_6", at: iso(at6), warehouseId: "wh_jkt", note: "", lines: [{ sku: "TOP-BUCKET-HTM", qty: 24, unitCost: 19500 }] }], sentAt: iso(t - 70 * DAY), sentVia: "whatsapp" });
    const at5 = t - 37 * DAY;
    const n5 = poNumber(t - 42 * DAY, 5);
    stockIn("TAS-TOTE-CNV", "wh_jkt", 40, at5, `Terima ${n5}`);
    stockIn("TOP-BUCKET-HTM", "wh_jkt", 30, at5, `Terima ${n5}`);
    pos.push({ id: "po_seed_5", number: n5, supplierId: "sup_aksesori", warehouseId: "wh_jkt", status: "received", createdAt: iso(t - 42 * DAY), orderedAt: iso(t - 42 * DAY), expectedAt: iso(t - 38 * DAY), closedAt: iso(at5), note: "", termsDays: 14, lines: [{ sku: "TAS-TOTE-CNV", qty: 40, unitCost: 31000, receivedQty: 40 }, { sku: "TOP-BUCKET-HTM", qty: 30, unitCost: 19500, receivedQty: 30 }], receipts: [{ id: "rcv_seed_5", at: iso(at5), warehouseId: "wh_jkt", note: "Telat 1 hari", lines: [{ sku: "TAS-TOTE-CNV", qty: 40, unitCost: 31000 }, { sku: "TOP-BUCKET-HTM", qty: 30, unitCost: 19500 }] }], sentAt: iso(t - 42 * DAY), sentVia: "whatsapp" });
  }

  // Payments: PO 1 paid in full on arrival (cash terms), PO 2 has a DP, PO 6 paid by transfer.
  const pay = (id: string, daysAgo: number, amount: number, method: SupplierPayment["method"], reference: string, note: string): SupplierPayment => ({ id, date: dayKey(new Date(t - daysAgo * DAY)), amount, method, reference, note, createdAt: iso(t - daysAgo * DAY), createdBy: "Akun Demo" });
  const payments: Record<string, SupplierPayment[]> = {
    po_seed_1: [pay("pay_seed_1", 20, 2_550_000, "transfer", "BRI 20112601", "Lunas saat barang tiba")],
    po_seed_2: [pay("pay_seed_2", 6, 1_000_000, "transfer", "BCA 061126", "DP")],
    po_seed_6: [pay("pay_seed_3", 55, 468_000, "transfer", "BCA 280926", "")],
  };
  const terms: Record<string, number> = { po_seed_1: 0, po_seed_2: 30, po_seed_3: 30 };
  for (const po of pos) {
    if (payments[po.id]) po.payments = payments[po.id];
    if (terms[po.id] !== undefined) po.termsDays = terms[po.id];
  }
  const p3 = pos.find((p) => p.id === "po_seed_3");
  if (p3) Object.assign(p3, { sentAt: p3.orderedAt, sentVia: "email" });

  // Last price per SKU from the receipts, oldest first so the newest wins.
  const receipts = pos.flatMap((po) => po.receipts.map((r) => ({ po, r }))).sort((a, b) => a.r.at.localeCompare(b.r.at));
  for (const { po, r } of receipts) {
    const sup = suppliers.find((s) => s.id === po.supplierId);
    if (!sup) continue;
    for (const l of r.lines) {
      const last = (sup.lastPrices ??= []);
      const entry = { sku: l.sku, unitCost: l.unitCost, at: r.at, poId: po.id };
      const i = last.findIndex((x) => x.sku === l.sku);
      if (i >= 0) last[i] = entry;
      else last.push(entry);
    }
  }

  // Bin locations: every SKU has a rack in Jakarta, most in Surabaya.
  const physical = db.products.filter((p) => !p.bundle?.length);
  const bins = physical.flatMap((p, i) => {
    const out = [{ sku: p.sku, warehouseId: "wh_jkt", code: `${"ABC"[Math.floor(i / 6)] ?? "D"}-${String((i % 6) + 1).padStart(2, "0")}-${String((i % 3) + 1).padStart(2, "0")}` }];
    if (i % 4 !== 3) out.push({ sku: p.sku, warehouseId: "wh_sby", code: `R${Math.floor(i / 5) + 1}-${String((i % 5) + 1).padStart(2, "0")}` });
    return out;
  }).filter((b) => db.warehouses.some((w) => w.id === b.warehouseId));

  // An open stock opname in Surabaya for accessories, partly counted.
  const accSkus = physical.filter((p) => p.category === "Aksesoris").map((p) => p.sku);
  const stocktakes = db.warehouses.some((w) => w.id === "wh_sby") && accSkus.length
    ? [{
        id: "so_seed_1",
        number: poNumber(t, 1).replace("PO", "SO"),
        warehouseId: "wh_sby",
        status: "counting" as const,
        createdAt: iso(t - 5 * 3600 * 1000),
        postedAt: null,
        note: "Cek rak aksesori",
        lines: accSkus.map((sku, i) => {
          const r = db.stock.find((s) => s.sku === sku && s.warehouseId === "wh_sby");
          const snap = r?.onHand ?? 0;
          return { sku, snapshot: snap, counted: i < 2 ? Math.max(r?.reserved ?? 0, snap - i) : null };
        }),
      }]
    : [];

  db.variantGroups = [...(db.variantGroups ?? []), ...groups];
  db.suppliers = [...(db.suppliers ?? []), ...suppliers];
  db.purchaseOrders = [...(db.purchaseOrders ?? []), ...pos];
  db.bins = [...(db.bins ?? []), ...bins];
  db.stocktakes = [...(db.stocktakes ?? []), ...stocktakes];

  // Stock changed above (receipts) and a bundle listing was added: re-sync listing stock at 100%.
  for (const l of db.listings) {
    if (!l.sku) continue;
    const p = product(l.sku);
    if (p?.bundle?.length) l.stock = bundleStock(db, p.bundle).available;
    else l.stock = Math.max(0, db.stock.filter((s) => s.sku === l.sku).reduce((a, s) => a + s.onHand - s.reserved, 0));
    l.lastSyncedAt ??= iso(t - 15 * 60 * 1000);
  }
  return withAdvancedInventory(now, db);
}
