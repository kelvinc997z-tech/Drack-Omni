import { dayKey } from "../format";
import type { DB, Listing, Order, Product, PurchaseOrder, StockLot, Supplier } from "../types";
import { allocate, type AllocBase } from "./allocation";
import { gtinCheckDigit } from "./barcodes";
import { bundleStock } from "./bundles";
import { expiredQty } from "./lots";

// Demo data for units of measure, lots/expiry, landed costs, reorder rules, dropship and production.
// Applied at the end of withInventory (lib/inventory/seed.ts), deterministic for a given clock.

const DAY = 86400 * 1000;
const ean = (body12: string) => body12 + gtinCheckDigit(body12);

export function withAdvancedInventory(now: Date, db: DB): DB {
  const t = now.getTime();
  const iso = (ms: number) => new Date(ms).toISOString();
  const day = (offset: number) => dayKey(new Date(t + offset * DAY));
  const product = (sku: string) => db.products.find((p) => p.sku === sku);
  const row = (sku: string, wh: string) => {
    let r = db.stock.find((s) => s.sku === sku && s.warehouseId === wh);
    if (!r) db.stock.push((r = { sku, warehouseId: wh, onHand: 0, reserved: 0 }));
    return r;
  };
  const hasWh = (id: string) => db.warehouses.some((w) => w.id === id);
  if (!hasWh("wh_jkt")) return db;
  const sby = hasWh("wh_sby");
  let mv = 0;
  const move = (sku: string, wh: string, delta: number, reason: DB["movements"][number]["reason"], note: string, at: number, extra: { lotNo?: string; valueDelta?: number } = {}) =>
    db.movements.push({ id: `mv_adv_${++mv}`, at: iso(at), sku, warehouseId: wh, delta, reason, note, ...extra });
  const addProduct = (p: Omit<Product, "createdAt">) => {
    if (product(p.sku)) return false;
    db.products.push({ ...p, createdAt: iso(t - 45 * DAY) });
    for (const w of db.warehouses) row(p.sku, w.id);
    return true;
  };
  const listing = (l: Omit<Listing, "stock" | "status" | "lastSyncedAt">) => {
    if (db.stores.some((s) => s.id === l.storeId) && !db.listings.some((x) => x.id === l.id)) db.listings.push({ ...l, stock: 0, status: "active", lastSyncedAt: null });
  };

  // ---- Units of measure: hijab bought per kodi (20), socks per lusin (12), serum per karton (24).
  const hijab = product("HIJ-VOAL-MOCCA");
  if (hijab) hijab.purchaseUnits = [{ name: "kodi", factor: 20 }];
  const socks = product("KOS-ANKLE-3P");
  if (socks) socks.purchaseUnits = [{ name: "lusin", factor: 12 }, { name: "karton", factor: 144 }];

  // ---- Suppliers: a cosmetics maker and a forwarder (vendor of the landed cost).
  const suppliers = (db.suppliers ??= []);
  const newSuppliers: Supplier[] = [
    { id: "sup_kosmetik", name: "PT Glowlab Kosmetika", contact: "Mbak Sinta", phone: "021-555-0177", email: "order@glowlab.example", leadTimeDays: 10, skus: ["SRM-NIA-30"], note: "Jual per karton isi 24.", createdAt: iso(t - 80 * DAY), city: "Tangerang", paymentTermsDays: 30, whatsapp: "0812-7700-1177", prices: [{ sku: "SRM-NIA-30", unitCost: 30000, minQty: 24, updatedAt: iso(t - 30 * DAY) }] },
    { id: "sup_kargo", name: "CV Kargo Nusantara", contact: "Pak Yosef", phone: "021-555-0133", email: "", leadTimeDays: 3, skus: [], note: "Forwarder: ongkir dan asuransi kiriman pemasok.", createdAt: iso(t - 80 * DAY), city: "Jakarta Utara", paymentTermsDays: 14, whatsapp: "0813-1100-0133" },
  ];
  for (const s of newSuppliers) if (!suppliers.some((x) => x.id === s.id)) suppliers.push(s);

  // ---- Lot-tracked cosmetic with lots near expiry (and one expired lot in Surabaya).
  const lots = (db.lots ??= []);
  if (addProduct({ sku: "SRM-NIA-30", name: "Serum Niacinamide 10% 30 ml", category: "Kecantikan", cost: 30000, price: 79000, weightGram: 80, emoji: "🧴", trackLots: true, barcode: ean("899700112233"), purchaseUnits: [{ name: "karton", factor: 24 }] })) {
    const serumLots: StockLot[] = [
      { sku: "SRM-NIA-30", warehouseId: "wh_jkt", lotNo: "SN2405A", expiry: day(12), qty: 6, receivedAt: iso(t - 120 * DAY) },
      { sku: "SRM-NIA-30", warehouseId: "wh_jkt", lotNo: "SN2406B", expiry: day(48), qty: 18, receivedAt: iso(t - 60 * DAY) },
      { sku: "SRM-NIA-30", warehouseId: "wh_jkt", lotNo: "SN2409C", expiry: day(240), qty: 24, receivedAt: iso(t - 5 * DAY) },
      ...(sby
        ? [
            { sku: "SRM-NIA-30", warehouseId: "wh_sby", lotNo: "SN2403X", expiry: day(-3), qty: 4, receivedAt: iso(t - 150 * DAY), expiredAt: iso(t - 2 * DAY) },
            { sku: "SRM-NIA-30", warehouseId: "wh_sby", lotNo: "SN2406B", expiry: day(48), qty: 10, receivedAt: iso(t - 55 * DAY) },
          ]
        : []),
    ];
    for (const l of serumLots) {
      lots.push(l);
      row(l.sku, l.warehouseId).onHand += l.qty;
      if (l.lotNo !== "SN2409C") move(l.sku, l.warehouseId, l.qty, "initial", `Stok awal lot ${l.lotNo}`, Date.parse(l.receivedAt), { lotNo: l.lotNo });
    }
    listing({ id: "ls_srm_1", storeId: "st_shopee_1", sku: "SRM-NIA-30", externalItemId: "2200008801", title: "Serum Niacinamide 10% 30ml Mencerahkan BPOM", price: 79000 });
    listing({ id: "ls_srm_2", storeId: "st_tiktok_1", sku: "SRM-NIA-30", externalItemId: "1729000008801", title: "Serum Niacinamide 10% 30 ml", price: 77000 });
  }

  // ---- Received POs: hijab in kodi, serum per karton with its lot (both carry the landed cost below).
  const pos = (db.purchaseOrders ??= []);
  const number = (offset: number, seq: number) => `PO-${dayKey(new Date(t + offset * DAY)).slice(2, 7).replace("-", "")}-${String(seq).padStart(4, "0")}`;
  if (hijab && !pos.some((p) => p.id === "po_seed_7")) {
    const at = t - 10 * DAY;
    const n = number(-13, 7);
    row("HIJ-VOAL-MOCCA", "wh_jkt").onHand += 60;
    move("HIJ-VOAL-MOCCA", "wh_jkt", 60, "purchase_in", `Terima ${n}`, at);
    pos.push({ id: "po_seed_7", number: n, supplierId: "sup_muslim", warehouseId: "wh_jkt", status: "received", createdAt: iso(t - 13 * DAY), orderedAt: iso(t - 13 * DAY), expectedAt: iso(t - 8 * DAY), closedAt: iso(at), note: "", termsDays: 0, sentAt: iso(t - 13 * DAY), sentVia: "whatsapp",
      lines: [{ sku: "HIJ-VOAL-MOCCA", qty: 60, unitCost: 17000, receivedQty: 60, uom: "kodi", uomFactor: 20, packCost: 340000 }],
      receipts: [{ id: "rcv_seed_7", at: iso(at), warehouseId: "wh_jkt", note: "3 kodi", lines: [{ sku: "HIJ-VOAL-MOCCA", qty: 60, unitCost: 17000 }] }],
      payments: [{ id: "pay_seed_7", date: dayKey(new Date(at)), amount: 1_020_000, method: "transfer", reference: "BRI 0711", note: "Lunas", createdAt: iso(at), createdBy: "Akun Demo" }] });
  }
  if (product("SRM-NIA-30") && !pos.some((p) => p.id === "po_seed_8")) {
    const at = t - 5 * DAY;
    const n = number(-15, 8);
    move("SRM-NIA-30", "wh_jkt", 24, "purchase_in", `Terima ${n} (lot SN2409C, exp ${day(240)})`, at, { lotNo: "SN2409C" });
    pos.push({ id: "po_seed_8", number: n, supplierId: "sup_kosmetik", warehouseId: "wh_jkt", status: "received", createdAt: iso(t - 15 * DAY), orderedAt: iso(t - 15 * DAY), expectedAt: iso(t - 5 * DAY), closedAt: iso(at), note: "", termsDays: 30, sentAt: iso(t - 15 * DAY), sentVia: "email",
      lines: [{ sku: "SRM-NIA-30", qty: 24, unitCost: 30000, receivedQty: 24, uom: "karton", uomFactor: 24, packCost: 720000 }],
      receipts: [{ id: "rcv_seed_8", at: iso(at), warehouseId: "wh_jkt", note: "", lines: [{ sku: "SRM-NIA-30", qty: 24, unitCost: 30000, lotNo: "SN2409C", expiry: day(240) }] }] });
  }

  // ---- Landed cost on both POs, by weight, billed by the forwarder (14-day terms, unpaid).
  const lcPos = ["po_seed_7", "po_seed_8"].filter((id) => pos.some((p) => p.id === id));
  if (lcPos.length && !(db.landedCosts ?? []).some((l) => l.id === "lc_seed_1")) {
    const at = t - 4 * DAY;
    const bases: AllocBase[] = lcPos.map((id) => {
      const po = pos.find((p) => p.id === id)!;
      const l = po.receipts[0].lines[0];
      return { poId: id, sku: l.sku, qty: l.qty, value: Math.round(l.qty * l.unitCost), weight: l.qty * (product(l.sku)?.weightGram ?? 0) };
    });
    const lines = [{ kind: "freight" as const, label: "Ongkir kiriman pemasok (truk)", amount: 120000 }, { kind: "other" as const, label: "Asuransi kiriman", amount: 30000 }];
    const { lines: alloc } = allocate(bases, 150000, "weight");
    const allocations = alloc.map((a) => {
      const p = product(a.sku)!;
      const onHand = db.stock.filter((s) => s.sku === a.sku).reduce((x, s) => x + Math.max(0, s.onHand), 0);
      const before = p.cost;
      p.cost = Math.round((onHand * before + a.amount) / onHand);
      move(a.sku, "wh_jkt", 0, "landed_cost", `LC seed: biaya ${a.amount} dibagi ke ${onHand} unit, HPP ${before} → ${p.cost}`, at, { valueDelta: a.amount });
      return { poId: a.poId, sku: a.sku, qty: a.qty, basis: a.basis, amount: a.amount, costBefore: before, costAfter: p.cost, onHand };
    });
    (db.landedCosts ??= []).push({ id: "lc_seed_1", number: `LC-${dayKey(new Date(at)).slice(2, 7).replace("-", "")}-0001`, date: dayKey(new Date(at)), status: "posted", poIds: lcPos, method: "weight", lines, vendorId: "sup_kargo", termsDays: 14, note: "Satu truk untuk dua kiriman", createdAt: iso(at), createdBy: "Akun Demo", postedAt: iso(at), allocations });
    for (const m of db.movements) if (m.id.startsWith("mv_adv_") && m.reason === "landed_cost") m.note = m.note.replace("LC seed", db.landedCosts.at(-1)!.number);
  }

  // ---- Min/max reorder rules (Jakarta).
  const rules = (db.reorderRules ??= []);
  const rule = (sku: string, min: number, max: number) => { if (product(sku) && !rules.some((r) => r.sku === sku && r.warehouseId === "wh_jkt")) rules.push({ sku, warehouseId: "wh_jkt", min, max }); };
  rule("TAS-TOTE-CNV", 10, 40);
  rule("KOS-ANKLE-3P", 24, 96);
  rule("SRM-NIA-30", 30, 72);

  // ---- Dropship: a tumbler shipped by Rupa Aksesori, one paid order waiting in a draft dropship PO.
  const aks = suppliers.find((s) => s.id === "sup_aksesori");
  if (aks && addProduct({ sku: "TMB-STL-500", name: "Tumbler Stainless 500 ml", category: "Aksesoris", cost: 38000, price: 89000, weightGram: 350, emoji: "🥤", barcode: ean("899700112240"), dropship: { supplierId: "sup_aksesori", qty: 34, source: "supplier", updatedAt: iso(t - DAY) } })) {
    aks.skus.push("TMB-STL-500");
    (aks.prices ??= []).push({ sku: "TMB-STL-500", unitCost: 38000, updatedAt: iso(t - 20 * DAY) });
    listing({ id: "ls_tmb_1", storeId: "st_tiktok_1", sku: "TMB-STL-500", externalItemId: "1729000008802", title: "Tumbler Stainless 500ml Tahan Panas Dingin", price: 87000 });
    if (db.stores.some((s) => s.id === "st_tiktok_1")) {
      const order: Order = { id: "od_seed_ds_1", storeId: "st_tiktok_1", externalOrderId: "577900880211", createdAt: iso(t - 3 * 3600 * 1000), buyerName: "Wulan Kusuma", buyerCity: "Bandung", items: [{ listingId: "ls_tmb_1", sku: "TMB-STL-500", name: "Tumbler Stainless 500ml Tahan Panas Dingin", qty: 1, price: 87000, dropship: "sup_aksesori" }], subtotal: 87000, shippingFee: 12000, platformFee: Math.round(87000 * 0.075), total: 99000, status: "to_process", courier: "J&T Express", trackingNo: null, warehouseId: "wh_jkt", stockReserved: true, stockDeducted: false };
      db.orders.push(order);
      const draft: PurchaseOrder = { id: "po_seed_ds_1", number: number(0, 9), supplierId: "sup_aksesori", warehouseId: "wh_jkt", status: "draft", createdAt: order.createdAt, orderedAt: null, expectedAt: null, closedAt: null, note: "Dropship: pemasok mengirim langsung ke pembeli", lines: [{ sku: "TMB-STL-500", qty: 1, unitCost: 38000, receivedQty: 0, orderId: order.id }], receipts: [], dropship: { orderIds: [order.id] } };
      pos.push(draft);
    }
  }

  // ---- Production: gift box = hijab + wallet + box and card (Rp 8.500). One run done, one draft.
  if (hijab && product("DMP-KULIT-CKL") && addProduct({ sku: "HMP-HIJ-BOX", name: "Gift Box Hijab Voal + Dompet Kulit", category: "Hampers", cost: 0, price: 219000, weightGram: 450, emoji: "🎁", barcode: ean("899700112257") })) {
    const comps = [{ sku: "HIJ-VOAL-MOCCA", qty: 1 }, { sku: "DMP-KULIT-CKL", qty: 1 }];
    (db.boms ??= []).push({ id: "bom_seed_1", sku: "HMP-HIJ-BOX", components: comps, extraCost: 8500, note: "Box kraft, kartu ucapan, pita", updatedAt: iso(t - 10 * DAY) });
    const runQty = 5;
    const free = (sku: string) => { const r = row(sku, "wh_jkt"); return r.onHand - r.reserved; };
    const at = t - 3 * DAY;
    const prods = (db.productions ??= []);
    const prefix = `PRD-${dayKey(new Date(t)).slice(2, 7).replace("-", "")}`;
    if (comps.every((c) => free(c.sku) >= c.qty * runQty)) {
      const unitCost = comps.reduce((a, c) => a + product(c.sku)!.cost * c.qty, 0) + 8500;
      for (const c of comps) {
        row(c.sku, "wh_jkt").onHand -= c.qty * runQty;
        move(c.sku, "wh_jkt", -c.qty * runQty, "production", `Bahan ${prefix}-0001 → HMP-HIJ-BOX`, at);
      }
      row("HMP-HIJ-BOX", "wh_jkt").onHand += runQty;
      move("HMP-HIJ-BOX", "wh_jkt", runQty, "production", `Hasil ${prefix}-0001 (HPP ${unitCost.toLocaleString("id-ID")}/unit)`, at);
      product("HMP-HIJ-BOX")!.cost = unitCost;
      prods.push({ id: "mo_seed_1", number: `${prefix}-0001`, bomId: "bom_seed_1", sku: "HMP-HIJ-BOX", qty: runQty, warehouseId: "wh_jkt", status: "done", createdAt: iso(at - 3600 * 1000), createdBy: "Akun Demo", doneAt: iso(at), unitCost, consumed: comps.map((c) => ({ sku: c.sku, qty: c.qty * runQty, unitCost: product(c.sku)!.cost })), note: "Stok hampers untuk promo" });
    }
    prods.push({ id: "mo_seed_2", number: `${prefix}-0002`, bomId: "bom_seed_1", sku: "HMP-HIJ-BOX", qty: 10, warehouseId: "wh_jkt", status: "draft", createdAt: iso(t - 2 * 3600 * 1000), createdBy: "Akun Demo", note: "" });
    listing({ id: "ls_hmp_1", storeId: "st_shopee_1", sku: "HMP-HIJ-BOX", externalItemId: "2200008803", title: "Gift Box Hampers Hijab Voal + Dompet Kulit", price: 219000 });
  }

  // Marketplace stock in sync with the rules of pushQty (expired lots out, dropship = declared quantity).
  for (const l of db.listings) {
    if (!l.sku) continue;
    const p = product(l.sku);
    if (!p) continue;
    let qty: number;
    if (p.dropship) qty = p.dropship.qty;
    else if (p.bundle?.length) qty = bundleStock(db, p.bundle).available;
    else qty = Math.max(0, db.stock.filter((s) => s.sku === l.sku).reduce((a, s) => a + s.onHand - s.reserved, 0) - expiredQty(db, l.sku, undefined, dayKey(now)));
    l.stock = Math.floor((qty * db.settings.stockPushPercent) / 100);
    l.lastSyncedAt ??= iso(t - 15 * 60 * 1000);
  }
  return db;
}

/** "Hapus data demo": drop the advanced records of removed seed SKUs and the fixed seed ids. */
export function wipeAdvancedDemo(db: DB, seedSkus: Set<string>) {
  if (db.lots) db.lots = db.lots.filter((l) => !seedSkus.has(l.sku));
  if (db.reorderRules) db.reorderRules = db.reorderRules.filter((r) => !seedSkus.has(r.sku));
  if (db.boms) db.boms = db.boms.filter((b) => !b.id.startsWith("bom_seed_") && !seedSkus.has(b.sku));
  if (db.productions) db.productions = db.productions.filter((m) => !m.id.startsWith("mo_seed_") && !seedSkus.has(m.sku));
  if (db.landedCosts) db.landedCosts = db.landedCosts.filter((l) => !l.id.startsWith("lc_seed_"));
}
