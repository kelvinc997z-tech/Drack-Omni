import "server-only";
import { newId, writeDB } from "../db";
import { syncStock } from "../erp";
import type { DB, PurchaseOrder, PurchaseOrderLine, Supplier } from "../types";
import { logMovement, refreshBundleCosts, requireInt, requireStockSku, requireWarehouse, stockRow } from "./ledger";
import { nextNumber, purchaseOrdersOf, suppliersOf } from "./store";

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

export function saveSupplier(input: { id?: string; name: string; contact: string; phone: string; email: string; leadTimeDays: number; note: string; skus: string[] }) {
  return writeDB((db) => {
    const name = input.name.trim();
    if (!name) throw new Error("Nama pemasok wajib diisi");
    requireInt(input.leadTimeDays, 0, "Lead time");
    if (input.leadTimeDays > 365) throw new Error("Lead time maksimal 365 hari");
    const skus = [...new Set(input.skus)];
    for (const s of skus) requireStockSku(db, s);
    const list = suppliersOf(db);
    if (list.some((s) => s.id !== input.id && s.name.toLowerCase() === name.toLowerCase())) throw new Error(`Pemasok "${name}" sudah ada`);
    const fields = { name, contact: input.contact.trim(), phone: input.phone.trim(), email: input.email.trim(), leadTimeDays: input.leadTimeDays, note: input.note.trim(), skus };
    if (input.id) {
      const s = requireSupplier(db, input.id);
      Object.assign(s, fields);
      return s;
    }
    const s: Supplier = { id: newId("sup"), ...fields, createdAt: new Date().toISOString() };
    list.push(s);
    return s;
  });
}

// ---- Purchase orders ------------------------------------------------------------

export function createPurchaseOrder(input: { supplierId: string; warehouseId: string; note?: string; lines: { sku: string; qty: number; unitCost: number }[] }) {
  return writeDB((db) => createPoIn(db, input));
}

function createPoIn(db: DB, input: { supplierId: string; warehouseId: string; note?: string; lines: { sku: string; qty: number; unitCost: number }[] }) {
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
  };
  list.push(po);
  return po;
}

/** Edit a draft: header fields and the full line list (qty 0 removes a line). */
export function updateDraft(id: string, input: { supplierId?: string; warehouseId?: string; note?: string; lines?: { sku: string; qty: number; unitCost: number }[] }) {
  writeDB((db) => {
    const po = findPo(db, id);
    if (po.status !== "draft") throw new Error("Hanya PO draft yang bisa diubah");
    if (input.supplierId) po.supplierId = requireSupplier(db, input.supplierId).id;
    if (input.warehouseId) po.warehouseId = requireWarehouse(db, input.warehouseId).id;
    if (input.note !== undefined) po.note = input.note.trim();
    if (input.lines) po.lines = cleanLines(db, input.lines.filter((l) => l.qty !== 0));
  });
}

/** Add a line to a draft; unitCost defaults to the product's current HPP. Same SKU adds to its qty. */
export function addPoLine(id: string, line: { sku: string; qty: number; unitCost?: number }) {
  writeDB((db) => {
    const po = findPo(db, id);
    if (po.status !== "draft") throw new Error("Hanya PO draft yang bisa diubah");
    po.lines = cleanLines(db, [...po.lines, { ...line, unitCost: line.unitCost ?? requireStockSku(db, line.sku).cost }]);
  });
}

export function placePurchaseOrder(id: string) {
  writeDB((db) => {
    const po = findPo(db, id);
    if (po.status !== "draft") throw new Error("PO ini sudah dipesan");
    if (!po.lines.length) throw new Error("Tambahkan minimal satu barang sebelum memesan");
    const sup = requireSupplier(db, po.supplierId);
    const now = Date.now();
    po.status = "ordered";
    po.orderedAt = new Date(now).toISOString();
    po.expectedAt = new Date(now + sup.leadTimeDays * DAY).toISOString();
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
export function createPosFromSuggestions(picks: { sku: string; qty: number; supplierId: string }[], warehouseId: string) {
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
      created.push(createPoIn(db, { supplierId, warehouseId, note: "Dari saran restock", lines: lines.map((l) => ({ sku: l.sku, qty: l.qty, unitCost: requireStockSku(db, l.sku).cost })) }));
    }
    return created;
  });
}
