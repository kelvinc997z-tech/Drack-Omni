import "server-only";
import { assertPlaceable, onPoEdited, type ApprovalActor } from "../approvals";
import { newId, writeDB } from "../db";
import { syncStock } from "../erp";
import type { DB, PurchaseOrder, PurchaseOrderLine, Supplier, SupplierPrice } from "../types";
import { logMovement, refreshBundleCosts, requireInt, requireStockSku, requireWarehouse, stockRow } from "./ledger";
import { validatePayment, type PayableBasis, type PaymentInput } from "./payables";
import { nextNumber, purchaseOrdersOf, suppliersOf } from "./store";
import { suggestedCost } from "./supplier-prices";
import { normalizeNpwp, normalizePhone, validateEmail } from "./supplier-profile";

// Suppliers and purchase orders.
//   draft → ordered → partial → received
//   draft | ordered → cancelled; partial can be closed (→ received) when the rest won't come.
// Receiving adds stock to the chosen warehouse (movement "purchase_in") and updates the
// product cost (HPP) with a moving weighted average over total on-hand:
//   newCost = round((onHandBefore × oldCost + qtyIn × unitCost) / (onHandBefore + qtyIn))
// where onHandBefore is the on-hand of that SKU summed over all warehouses (negatives as 0).

const DAY = 86400 * 1000;

export function remainingOf(l: PurchaseOrderLine) {
  return Math.max(0, l.qty - l.receivedQty);
}

/** Open (ordered / partial) and past its expected arrival date. */
export function isLate(po: PurchaseOrder, now = Date.now()) {
  return (po.status === "ordered" || po.status === "partial") && !!po.expectedAt && Date.parse(po.expectedAt) < now;
}

export function poTotal(po: PurchaseOrder) {
  return po.lines.reduce((a, l) => a + l.qty * l.unitCost, 0);
}

/** Units still expected per SKU from open purchase orders (ordered / partial). */
export function incomingBySku(db: DB) {
  const m = new Map<string, number>();
  for (const po of db.purchaseOrders ?? []) {
    if (po.status !== "ordered" && po.status !== "partial") continue;
    for (const l of po.lines) m.set(l.sku, (m.get(l.sku) ?? 0) + remainingOf(l));
  }
  return m;
}

/** Preferred supplier of a SKU: the first supplier that lists it. */
export function supplierFor(db: DB, sku: string): Supplier | null {
  return (db.suppliers ?? []).find((s) => s.skus.includes(sku)) ?? null;
}

/** Moving weighted average cost after receiving `qty` units at `unitCost`. */
export function weightedCost(onHandBefore: number, oldCost: number, qty: number, unitCost: number) {
  const base = Math.max(0, onHandBefore);
  if (base + qty <= 0) return unitCost;
  return Math.round((base * oldCost + qty * unitCost) / (base + qty));
}

function findPo(db: DB, id: string) {
  const po = purchaseOrdersOf(db).find((p) => p.id === id);
  if (!po) throw new Error("PO tidak ditemukan");
  return po;
}

function requireSupplier(db: DB, id: string) {
  const s = suppliersOf(db).find((x) => x.id === id);
  if (!s) throw new Error("Pemasok tidak ditemukan");
  return s;
}

function cleanLines(db: DB, lines: { sku: string; qty: number; unitCost: number }[]) {
  const merged = new Map<string, PurchaseOrderLine>();
  for (const l of lines) {
    requireStockSku(db, l.sku);
    requireInt(l.qty, 1, `Jumlah ${l.sku}`);
    requireInt(l.unitCost, 0, `Harga beli ${l.sku}`);
    const prev = merged.get(l.sku);
    if (prev) prev.qty += l.qty;
    else merged.set(l.sku, { sku: l.sku, qty: l.qty, unitCost: l.unitCost, receivedQty: 0 });
  }
  return [...merged.values()];
}

// ---- Suppliers ----------------------------------------------------------------

/** Optional profile fields: undefined = keep the stored value (forms that do not show a field leave it alone). */
export type SupplierProfileInput = {
  address?: string;
  city?: string;
  bankName?: string;
  bankAccount?: string;
  bankHolder?: string;
  npwp?: string;
  paymentTermsDays?: number;
  whatsapp?: string;
};

const MAX = { address: 200, city: 60, bankName: 60, bankHolder: 80 } as const;

function cleanProfile(input: SupplierProfileInput) {
  const out: Partial<Supplier> = {};
  for (const k of ["address", "city", "bankName", "bankHolder"] as const) {
    const v = input[k];
    if (v === undefined) continue;
    if (v.trim().length > MAX[k]) throw new Error(`Isian terlalu panjang (maks. ${MAX[k]} karakter)`);
    out[k] = v.trim();
  }
  if (input.bankAccount !== undefined) {
    const v = input.bankAccount.replace(/[\s.-]/g, "");
    if (v && !/^\d{5,20}$/.test(v)) throw new Error("Nomor rekening hanya angka, 5 sampai 20 digit");
    out.bankAccount = v;
  }
  if (input.npwp !== undefined) out.npwp = normalizeNpwp(input.npwp);
  if (input.whatsapp !== undefined) {
    normalizePhone(input.whatsapp, { mobile: true });
    out.whatsapp = input.whatsapp.trim();
  }
  if (input.paymentTermsDays !== undefined) {
    requireInt(input.paymentTermsDays, 0, "Termin pembayaran");
    if (input.paymentTermsDays > 180) throw new Error("Termin pembayaran maksimal 180 hari");
    out.paymentTermsDays = input.paymentTermsDays;
  }
  return out;
}

export function saveSupplier(input: { id?: string; name: string; contact: string; phone: string; email: string; leadTimeDays: number; note: string; skus?: string[] } & SupplierProfileInput) {
  return writeDB((db) => {
    const name = input.name.trim();
    if (!name) throw new Error("Nama pemasok wajib diisi");
    if (name.length > 80) throw new Error("Nama pemasok maksimal 80 karakter");
    requireInt(input.leadTimeDays, 0, "Lead time");
    if (input.leadTimeDays > 365) throw new Error("Lead time maksimal 365 hari");
    normalizePhone(input.phone);
    const email = validateEmail(input.email);
    const list = suppliersOf(db);
    const existing = input.id ? requireSupplier(db, input.id) : undefined;
    const skus = input.skus === undefined ? (existing?.skus ?? []) : [...new Set(input.skus)];
    for (const s of skus) requireStockSku(db, s);
    if (list.some((s) => s.id !== input.id && s.name.toLowerCase() === name.toLowerCase())) throw new Error(`Pemasok "${name}" sudah ada`);
    const fields = { name, contact: input.contact.trim(), phone: input.phone.trim(), email, leadTimeDays: input.leadTimeDays, note: input.note.trim(), skus, ...cleanProfile(input) };
    if (existing) {
      Object.assign(existing, fields);
      return existing;
    }
    const s: Supplier = { id: newId("sup"), ...fields, createdAt: new Date().toISOString() };
    list.push(s);
    return s;
  });
}

function upsertPrice(db: DB, s: Supplier, sku: string, unitCost: number, minQty?: number) {
  requireStockSku(db, sku);
  requireInt(unitCost, 0, `Harga ${sku}`);
  if (minQty !== undefined) requireInt(minQty, 1, `Minimal order ${sku}`);
  const prices = (s.prices ??= []);
  const entry: SupplierPrice = { sku, unitCost, ...(minQty ? { minQty } : {}), updatedAt: new Date().toISOString() };
  const i = prices.findIndex((p) => p.sku === sku);
  if (i >= 0) prices[i] = entry;
  else prices.push(entry);
}

/** Add or update one price-list entry (unitCost null removes it). */
export function setSupplierPrice(supplierId: string, sku: string, unitCost: number | null, minQty?: number) {
  writeDB((db) => {
    const s = requireSupplier(db, supplierId);
    if (unitCost === null) s.prices = (s.prices ?? []).filter((p) => p.sku !== sku);
    else upsertPrice(db, s, sku, unitCost, minQty);
  });
}

/** Save the whole price-list table: entries with a null cost are removed, unchanged ones keep their date. */
export function saveSupplierPrices(supplierId: string, rows: { sku: string; unitCost: number | null; minQty?: number }[]) {
  return writeDB((db) => {
    const s = requireSupplier(db, supplierId);
    let changed = 0;
    for (const r of rows) {
      const cur = s.prices?.find((p) => p.sku === r.sku);
      if (r.unitCost === null) {
        if (cur) {
          s.prices = s.prices!.filter((p) => p.sku !== r.sku);
          changed++;
        }
        continue;
      }
      if (cur && cur.unitCost === r.unitCost && cur.minQty === r.minQty) continue;
      upsertPrice(db, s, r.sku, r.unitCost, r.minQty);
      changed++;
    }
    return changed;
  });
}

// ---- Purchase orders ------------------------------------------------------------

export function createPurchaseOrder(input: { supplierId: string; warehouseId: string; note?: string; lines: { sku: string; qty: number; unitCost: number }[]; createdBy?: ApprovalActor }) {
  return writeDB((db) => createPoIn(db, input));
}

function createPoIn(db: DB, input: { supplierId: string; warehouseId: string; note?: string; lines: { sku: string; qty: number; unitCost: number }[]; createdBy?: ApprovalActor }) {
  requireSupplier(db, input.supplierId);
  requireWarehouse(db, input.warehouseId);
  const list = purchaseOrdersOf(db);
  const po: PurchaseOrder = {
    id: newId("po"),
    number: nextNumber(list.map((p) => p.number), "PO"),
    supplierId: input.supplierId,
    warehouseId: input.warehouseId,
    status: "draft",
    createdAt: new Date().toISOString(),
    orderedAt: null,
    expectedAt: null,
    closedAt: null,
    note: (input.note ?? "").trim(),
    lines: cleanLines(db, input.lines),
    receipts: [],
    ...(input.createdBy ? { createdBy: input.createdBy } : {}),
  };
  list.push(po);
  return po;
}

/**
 * Edit a draft: header fields and the full line list (qty 0 removes a line).
 * `reprice`: refill every line's cost from the (new) supplier's prices (see suggestedCost).
 * `savePrices`: SKUs whose line cost is written to the supplier's price list.
 */
export function updateDraft(id: string, input: { supplierId?: string; warehouseId?: string; note?: string; lines?: { sku: string; qty: number; unitCost: number }[]; reprice?: boolean; savePrices?: string[] }) {
  writeDB((db) => {
    const po = findPo(db, id);
    if (po.status !== "draft") throw new Error("Hanya PO draft yang bisa diubah");
    if (input.supplierId) po.supplierId = requireSupplier(db, input.supplierId).id;
    if (input.warehouseId) po.warehouseId = requireWarehouse(db, input.warehouseId).id;
    if (input.note !== undefined) po.note = input.note.trim();
    if (input.lines) po.lines = cleanLines(db, input.lines.filter((l) => l.qty !== 0));
    if (input.reprice) for (const l of po.lines) l.unitCost = suggestedCost(db, po.supplierId, l.sku).unitCost;
    const sup = requireSupplier(db, po.supplierId);
    for (const sku of input.savePrices ?? []) {
      const l = po.lines.find((x) => x.sku === sku);
      if (l) upsertPrice(db, sup, sku, l.unitCost, sup.prices?.find((p) => p.sku === sku)?.minQty);
    }
    onPoEdited(db, po);
  });
}

/**
 * Add a line to a draft. Without unitCost it auto-fills: supplier price list → last price from this
 * supplier → product HPP. Same SKU adds to its qty. `savePrice` also writes the cost to the price list.
 */
export function addPoLine(id: string, line: { sku: string; qty: number; unitCost?: number; savePrice?: boolean }) {
  writeDB((db) => {
    const po = findPo(db, id);
    if (po.status !== "draft") throw new Error("Hanya PO draft yang bisa diubah");
    requireStockSku(db, line.sku);
    const unitCost = line.unitCost ?? suggestedCost(db, po.supplierId, line.sku).unitCost;
    po.lines = cleanLines(db, [...po.lines, { sku: line.sku, qty: line.qty, unitCost }]);
    if (line.savePrice) {
      const sup = requireSupplier(db, po.supplierId);
      upsertPrice(db, sup, line.sku, unitCost, sup.prices?.find((p) => p.sku === line.sku)?.minQty);
    }
    onPoEdited(db, po);
  });
}

/** Place a draft. Freezes the supplier's payment terms on the PO; `sent` marks it as already sent to the supplier. */
export function placePurchaseOrder(id: string, opts: { sent?: boolean } = {}) {
  writeDB((db) => {
    const po = findPo(db, id);
    if (po.status !== "draft") throw new Error("PO ini sudah dipesan");
    if (!po.lines.length) throw new Error("Tambahkan minimal satu barang sebelum memesan");
    assertPlaceable(db, po);
    const sup = requireSupplier(db, po.supplierId);
    const now = Date.now();
    po.status = "ordered";
    po.orderedAt = new Date(now).toISOString();
    po.expectedAt = new Date(now + sup.leadTimeDays * DAY).toISOString();
    po.termsDays = sup.paymentTermsDays ?? 0;
    if (opts.sent) {
      po.sentAt = po.orderedAt;
      po.sentVia = "manual";
    }
  });
}

/** Record that the PO was sent to the supplier (WhatsApp / email button). The first send keeps its time. */
export function markPoSent(id: string, via: "whatsapp" | "email") {
  return writeDB((db) => {
    const po = findPo(db, id);
    if (po.status === "cancelled") throw new Error("PO ini dibatalkan");
    if (!po.sentAt) {
      po.sentAt = new Date().toISOString();
      po.sentVia = via;
    }
    return po.sentAt;
  });
}

/** Cancel a draft/ordered PO, or close a partially received one (the rest will not arrive). */
export function cancelPurchaseOrder(id: string) {
  return writeDB((db) => {
    const po = findPo(db, id);
    if (po.status === "draft" || po.status === "ordered") po.status = "cancelled";
    else if (po.status === "partial") po.status = "received";
    else throw new Error("PO ini sudah selesai atau dibatalkan");
    po.closedAt = new Date().toISOString();
    return po.status;
  });
}

/** Receive goods into `warehouseId`. `lines` qty may not exceed what is still outstanding. */
export async function receivePurchaseOrder(id: string, input: { warehouseId: string; note?: string; lines: { sku: string; qty: number }[] }) {
  const skus = writeDB((db) => {
    const po = findPo(db, id);
    if (po.status !== "ordered" && po.status !== "partial") throw new Error(po.status === "draft" ? "Pesan PO ke pemasok dulu sebelum menerima barang" : "PO ini sudah ditutup");
    requireWarehouse(db, input.warehouseId);
    // Merge repeated SKUs so two entries cannot each pass the "sisa" check and over-receive together.
    const merged = new Map<string, number>();
    for (const l of input.lines) if (l.qty !== 0) merged.set(l.sku, (merged.get(l.sku) ?? 0) + l.qty);
    const take = [...merged].map(([sku, qty]) => ({ sku, qty }));
    if (!take.length) throw new Error("Isi jumlah barang yang diterima");
    for (const l of take) {
      requireInt(l.qty, 1, `Jumlah diterima ${l.sku}`);
      const line = po.lines.find((x) => x.sku === l.sku);
      if (!line) throw new Error(`${l.sku} tidak ada di PO ini`);
      if (l.qty > remainingOf(line)) throw new Error(`Jumlah diterima ${l.sku} melebihi sisa pesanan (${remainingOf(line)})`);
    }
    const at = new Date().toISOString();
    const receipt = { id: newId("rcv"), at, warehouseId: input.warehouseId, note: (input.note ?? "").trim(), lines: [] as { sku: string; qty: number; unitCost: number }[] };
    for (const l of take) {
      const line = po.lines.find((x) => x.sku === l.sku)!;
      const p = requireStockSku(db, l.sku);
      const before = db.stock.filter((s) => s.sku === l.sku).reduce((a, s) => a + s.onHand, 0);
      p.cost = weightedCost(before, p.cost, l.qty, line.unitCost);
      stockRow(db, l.sku, input.warehouseId).onHand += l.qty;
      line.receivedQty += l.qty;
      receipt.lines.push({ sku: l.sku, qty: l.qty, unitCost: line.unitCost });
      logMovement(db, { sku: l.sku, warehouseId: input.warehouseId, delta: l.qty, reason: "purchase_in", note: `Terima ${po.number}${receipt.note ? `: ${receipt.note}` : ""}` }, at);
    }
    po.receipts.push(receipt);
    const sup = suppliersOf(db).find((x) => x.id === po.supplierId);
    if (sup) {
      const last = (sup.lastPrices ??= []);
      for (const l of receipt.lines) {
        const entry = { sku: l.sku, unitCost: l.unitCost, at, poId: po.id };
        const i = last.findIndex((x) => x.sku === l.sku);
        if (i >= 0) last[i] = entry;
        else last.push(entry);
      }
    }
    if (po.lines.every((x) => remainingOf(x) === 0)) {
      po.status = "received";
      po.closedAt = at;
    } else po.status = "partial";
    refreshBundleCosts(db);
    return take.map((l) => l.sku);
  });
  await syncStock(skus);
}

/** One draft PO per supplier from restock picks. Returns the created PO numbers. */
export function createPosFromSuggestions(picks: { sku: string; qty: number; supplierId: string }[], warehouseId: string, createdBy?: ApprovalActor) {
  return writeDB((db) => {
    const take = picks.filter((p) => p.qty > 0);
    if (!take.length) throw new Error("Pilih minimal satu barang dengan jumlah lebih dari 0");
    const bySupplier = new Map<string, typeof take>();
    for (const p of take) {
      if (!p.supplierId) throw new Error(`Pilih pemasok untuk ${p.sku}`);
      bySupplier.set(p.supplierId, [...(bySupplier.get(p.supplierId) ?? []), p]);
    }
    const created: PurchaseOrder[] = [];
    for (const [supplierId, lines] of bySupplier) {
      created.push(createPoIn(db, { supplierId, warehouseId, note: "Dari saran restock", createdBy, lines: lines.map((l) => ({ sku: l.sku, qty: l.qty, unitCost: (requireStockSku(db, l.sku), suggestedCost(db, supplierId, l.sku).unitCost) })) }));
    }
    return created;
  });
}

// ---- Payments to suppliers (hutang) ----------------------------------------------------

/** Record a payment (or a refund from the supplier) against a PO. Rules: lib/inventory/payables.ts. */
export function recordSupplierPayment(poId: string, input: PaymentInput, createdBy: string, confirmOverpay = false) {
  return writeDB((db) => {
    const po = findPo(db, poId);
    const p = validatePayment(db, po, input, confirmOverpay);
    (po.payments ??= []).push({ id: newId("pay"), ...p, createdAt: new Date().toISOString(), createdBy });
    return po.number;
  });
}

export function deleteSupplierPayment(poId: string, paymentId: string) {
  writeDB((db) => {
    const po = findPo(db, poId);
    const i = (po.payments ?? []).findIndex((p) => p.id === paymentId);
    if (i < 0) throw new Error("Pembayaran tidak ditemukan");
    po.payments!.splice(i, 1);
  });
}

export function setPayableBasis(basis: PayableBasis) {
  writeDB((db) => {
    if (basis !== "received" && basis !== "ordered") throw new Error("Dasar hutang tidak valid");
    db.settings.payableBasis = basis;
  });
}
