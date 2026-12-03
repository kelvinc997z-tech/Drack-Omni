import "server-only";
import { newId, writeDB } from "../db";
import { dayKey, rupiah } from "../format";
import type { DB, LandedCost, LandedCostAllocation, LandedCostKind, LandedCostMethod, SupplierPaymentMethod } from "../types";
import { logMovement, refreshBundleCosts, requireInt } from "./ledger";
import { addDays, daysBetween, PAY_METHODS, type PaymentInput, type PayStatus } from "./payables";
import { nextNumber, purchaseOrdersOf, suppliersOf } from "./store";
import { allocate, effectiveMethod, type AllocBase } from "./allocation";
import { lineValue } from "./uom";

export { allocate, effectiveMethod, splitAmount, type AllocBase } from "./allocation";

// Landed costs (biaya tambahan pembelian): supplier freight, import duty and other costs that belong to
// goods already received on one or more POs. Flow: draft (POs, cost lines, method) → preview → post.
//
// Allocation base per received PO line (qty and value from the receipts, weight = qty × product weight):
//   value:    share ∝ received value             quantity: share ∝ received qty
//   weight:   share ∝ received qty × weightGram  (falls back to value, then quantity, when the base sums to 0)
// Shares are whole rupiah by largest remainder, so they always add up to the total exactly.
//
// Posting adds each SKU's share to its HPP with the moving average from that moment:
//   newCost = round((onHand × oldCost + share) / onHand)        onHand = all warehouses, at posting time
// Units already sold keep the HPP they were sold at (the P&L is not rewritten). When nothing is on hand
// the share is recorded but HPP stays (onHand 0 in the allocation). Each SKU gets a valuation movement
// (reason "landed_cost", delta 0, valueDelta = share absorbed) as the audit trail. Posted costs are final.
//
// A landed cost can name a vendor (a supplier, e.g. the forwarder) with payment terms: it then carries its
// own payable and payments, with the same rules as PO payables (lib/inventory/payables.ts).

export const LC_KIND_LABEL: Record<LandedCostKind, string> = { freight: "Ongkir pemasok", duty: "Bea masuk", other: "Biaya lain" };
export const LC_METHOD_LABEL: Record<LandedCostMethod, string> = { value: "Nilai barang", quantity: "Jumlah unit", weight: "Berat" };
export const LC_KINDS = Object.keys(LC_KIND_LABEL) as LandedCostKind[];
export const LC_METHODS = Object.keys(LC_METHOD_LABEL) as LandedCostMethod[];

export const landedCostsOf = (db: DB): LandedCost[] => (db.landedCosts ??= []);
export const listLandedCosts = (db: DB): LandedCost[] => db.landedCosts ?? [];
export const lcTotal = (lc: Pick<LandedCost, "lines">) => lc.lines.reduce((a, l) => a + l.amount, 0);

/** Allocation bases from what was received on the given POs (per PO and SKU). */
export function lcBases(db: DB, poIds: string[]): AllocBase[] {
  const out: AllocBase[] = [];
  for (const id of poIds) {
    const po = (db.purchaseOrders ?? []).find((p) => p.id === id);
    if (!po || po.dropship) continue;
    const by = new Map<string, AllocBase>();
    for (const r of po.receipts) for (const l of r.lines) {
      const b = by.get(l.sku) ?? { poId: po.id, sku: l.sku, qty: 0, value: 0, weight: 0 };
      b.qty += l.qty;
      b.value += lineValue(l.qty, l.unitCost);
      b.weight += l.qty * (db.products.find((p) => p.sku === l.sku)?.weightGram ?? 0);
      by.set(l.sku, b);
    }
    out.push(...by.values());
  }
  return out;
}

const onHandOf = (db: DB, sku: string) => db.stock.filter((s) => s.sku === sku).reduce((a, s) => a + Math.max(0, s.onHand), 0);

/** Preview (draft) or the stored allocation (posted), with the HPP each SKU would get. */
export function lcAllocation(db: DB, lc: LandedCost): { method: LandedCostMethod; lines: LandedCostAllocation[] } {
  if (lc.status === "posted" && lc.allocations) return { method: effectiveMethod(lcBases(db, lc.poIds), lc.method), lines: lc.allocations };
  const { method, lines } = allocate(lcBases(db, lc.poIds), lcTotal(lc), lc.method);
  const perSku = new Map<string, number>();
  for (const l of lines) perSku.set(l.sku, (perSku.get(l.sku) ?? 0) + l.amount);
  return {
    method,
    lines: lines.map((l) => {
      const p = db.products.find((x) => x.sku === l.sku);
      const onHand = onHandOf(db, l.sku);
      const before = p?.cost ?? 0;
      return { poId: l.poId, sku: l.sku, qty: l.qty, basis: l.basis, amount: l.amount, costBefore: before, costAfter: onHand > 0 ? Math.round((onHand * before + perSku.get(l.sku)!) / onHand) : before, onHand };
    }),
  };
}

export type LandedCostInput = {
  id?: string;
  date: string;
  poIds: string[];
  method: LandedCostMethod;
  lines: { kind: LandedCostKind; label: string; amount: number }[];
  vendorId: string | null;
  termsDays?: number;
  note: string;
};

function cleanInput(db: DB, input: LandedCostInput) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(`${input.date}T00:00:00Z`))) throw new Error("Tanggal tidak valid");
  const poIds = [...new Set(input.poIds)];
  if (!poIds.length) throw new Error("Pilih minimal satu PO yang sudah diterima");
  for (const id of poIds) {
    const po = purchaseOrdersOf(db).find((p) => p.id === id);
    if (!po) throw new Error("PO tidak ditemukan");
    if (po.dropship) throw new Error(`${po.number} adalah PO dropship (tidak masuk gudang)`);
    if (!po.receipts.length) throw new Error(`${po.number} belum menerima barang`);
  }
  if (!LC_METHODS.includes(input.method)) throw new Error("Metode alokasi tidak valid");
  const lines = input.lines.filter((l) => l.amount !== 0);
  if (!lines.length) throw new Error("Isi minimal satu biaya");
  for (const l of lines) {
    if (!LC_KINDS.includes(l.kind)) throw new Error("Jenis biaya tidak valid");
    requireInt(l.amount, 1, `Nominal ${l.label || LC_KIND_LABEL[l.kind]}`);
    if (l.label.trim().length > 60) throw new Error("Keterangan biaya maksimal 60 karakter");
  }
  if (input.vendorId && !suppliersOf(db).some((s) => s.id === input.vendorId)) throw new Error("Vendor tidak ditemukan");
  if (input.termsDays !== undefined) {
    requireInt(input.termsDays, 0, "Termin");
    if (input.termsDays > 180) throw new Error("Termin maksimal 180 hari");
  }
  if (input.note.length > 200) throw new Error("Catatan maksimal 200 karakter");
  return { date: input.date, poIds, method: input.method, lines: lines.map((l) => ({ kind: l.kind, label: l.label.trim() || LC_KIND_LABEL[l.kind], amount: l.amount })), vendorId: input.vendorId || null, termsDays: input.vendorId ? (input.termsDays ?? suppliersOf(db).find((s) => s.id === input.vendorId)?.paymentTermsDays ?? 0) : undefined, note: input.note.trim() };
}

export function saveLandedCost(input: LandedCostInput, author: string) {
  return writeDB((db) => {
    const fields = cleanInput(db, input);
    const list = landedCostsOf(db);
    if (input.id) {
      const lc = list.find((x) => x.id === input.id);
      if (!lc) throw new Error("Biaya tambahan tidak ditemukan");
      if (lc.status !== "draft") throw new Error("Biaya yang sudah diposting tidak bisa diubah");
      Object.assign(lc, fields);
      if (!fields.vendorId) delete lc.termsDays;
      return lc;
    }
    const lc: LandedCost = { id: newId("lc"), number: nextNumber(list.map((x) => x.number), "LC"), status: "draft", ...fields, createdAt: new Date().toISOString(), createdBy: author };
    if (lc.termsDays === undefined) delete lc.termsDays;
    list.push(lc);
    return lc;
  });
}

export function deleteLandedCostDraft(id: string) {
  writeDB((db) => {
    const list = landedCostsOf(db);
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) throw new Error("Biaya tambahan tidak ditemukan");
    if (list[i].status !== "draft") throw new Error("Biaya yang sudah diposting tidak bisa dihapus");
    list.splice(i, 1);
  });
}

/** Post a draft: add the shares to HPP (moving average from now), write valuation movements, freeze the allocation. */
export function postLandedCost(id: string) {
  return writeDB((db) => {
    const lc = landedCostsOf(db).find((x) => x.id === id);
    if (!lc) throw new Error("Biaya tambahan tidak ditemukan");
    if (lc.status !== "draft") throw new Error("Biaya ini sudah diposting");
    cleanInput(db, lc);
    const { lines } = lcAllocation(db, lc);
    if (!lines.length) throw new Error("PO yang dipilih belum punya barang diterima");
    const at = new Date().toISOString();
    const perSku = new Map<string, number>();
    for (const l of lines) perSku.set(l.sku, (perSku.get(l.sku) ?? 0) + l.amount);
    const changed: { sku: string; before: number; after: number; onHand: number }[] = [];
    for (const [sku, amount] of perSku) {
      const p = db.products.find((x) => x.sku === sku);
      if (!p) continue;
      const onHand = onHandOf(db, sku);
      const before = p.cost;
      if (onHand > 0) p.cost = Math.round((onHand * before + amount) / onHand);
      changed.push({ sku, before, after: p.cost, onHand });
      const wh = purchaseOrdersOf(db).find((x) => x.id === lines.find((l) => l.sku === sku)!.poId)?.warehouseId ?? db.settings.defaultWarehouseId;
      logMovement(db, {
        sku,
        warehouseId: wh,
        delta: 0,
        reason: "landed_cost",
        note: onHand > 0 ? `${lc.number}: biaya ${rupiah(amount)} dibagi ke ${onHand} unit, HPP ${rupiah(before)} → ${rupiah(p.cost)}` : `${lc.number}: biaya ${rupiah(amount)}, stok habis, HPP tetap ${rupiah(before)}`,
        valueDelta: onHand > 0 ? amount : 0,
      }, at);
    }
    lc.allocations = lines.map((l) => {
      const c = changed.find((x) => x.sku === l.sku);
      return { ...l, costBefore: c?.before ?? l.costBefore, costAfter: c?.after ?? l.costAfter, onHand: c?.onHand ?? l.onHand };
    });
    lc.status = "posted";
    lc.postedAt = at;
    refreshBundleCosts(db);
    return { number: lc.number, skus: changed.length };
  });
}

/** Landed costs posted against a PO, with the PO's share of each. */
export function lcForPo(db: DB, poId: string) {
  return listLandedCosts(db)
    .filter((lc) => lc.poIds.includes(poId))
    .map((lc) => ({ lc, share: lcAllocation(db, lc).lines.filter((l) => l.poId === poId).reduce((a, l) => a + l.amount, 0) }));
}

// ---- Payable of a landed cost with a vendor --------------------------------------------------------

export type LcPayable = { lc: LandedCost; total: number; paid: number; outstanding: number; status: PayStatus; dueDate: string | null; overdue: boolean; daysLate: number | null };

export function lcPayable(lc: LandedCost, now = new Date()): LcPayable {
  const total = lc.status === "posted" && lc.vendorId ? lcTotal(lc) : 0;
  const paid = (lc.payments ?? []).reduce((a, p) => a + (p.kind === "refund" ? -p.amount : p.amount), 0);
  const outstanding = Math.max(0, total - paid);
  const status: PayStatus = paid > total ? "refund" : paid <= 0 ? "unpaid" : paid >= total ? "paid" : "partial";
  const dueDate = total > 0 ? addDays(lc.date, lc.termsDays ?? 0) : null;
  const daysLate = dueDate ? daysBetween(dueDate, dayKey(now)) : null;
  return { lc, total, paid, outstanding, status, dueDate, overdue: outstanding > 0 && daysLate !== null && daysLate > 0, daysLate };
}

export function lcPayables(db: DB, now = new Date()) {
  return listLandedCosts(db).filter((lc) => lc.status === "posted" && lc.vendorId).map((lc) => lcPayable(lc, now));
}

export function recordLcPayment(id: string, input: PaymentInput, author: string, confirmOverpay = false, now = new Date()) {
  return writeDB((db) => {
    const lc = landedCostsOf(db).find((x) => x.id === id);
    if (!lc) throw new Error("Biaya tambahan tidak ditemukan");
    if (lc.status !== "posted" || !lc.vendorId) throw new Error("Hanya biaya yang sudah diposting dan punya vendor yang punya hutang");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(`${input.date}T00:00:00Z`))) throw new Error("Tanggal tidak valid");
    if (input.date > dayKey(now)) throw new Error("Tanggal pembayaran tidak boleh di masa depan");
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new Error("Nominal harus lebih dari 0");
    if (!(PAY_METHODS as string[]).includes(input.method)) throw new Error("Metode pembayaran tidak valid");
    if (input.reference.length > 80 || input.note.length > 200) throw new Error("Referensi atau catatan terlalu panjang");
    const p = lcPayable(lc, now);
    if (p.paid + input.amount > p.total && !confirmOverpay) throw new Error(`Pembayaran melebihi total biaya (sisa ${rupiah(p.outstanding)}). Centang konfirmasi lebih bayar bila memang disengaja.`);
    (lc.payments ??= []).push({ id: newId("pay"), date: input.date, amount: input.amount, method: input.method as SupplierPaymentMethod, reference: input.reference.trim(), note: input.note.trim(), createdAt: now.toISOString(), createdBy: author });
    return lc.number;
  });
}
