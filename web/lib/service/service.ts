import "server-only";
import { newId, writeDB } from "../db";
import { setStatus, syncStock } from "../erp";
import { nextNumber } from "../inventory/store";
import { invoiceAll } from "../sales/service";
import { repairsOf } from "../sales/store";
import type { RepairStatus } from "../sales/types";
import type { DB } from "../types";
import { assertPartsFree, assertTransition, partsEditable, REPAIR_STATUS_LABEL, serviceOrder, validateRepair, type RepairInput } from "./repairs";

function ticket(db: DB, id: string) {
  const t = repairsOf(db).find((x) => x.id === id);
  if (!t) throw new Error("Tiket servis tidak ditemukan");
  return t;
}

export function createRepair(input: RepairInput, by: string) {
  return writeDB((db) => {
    const v = validateRepair(db, input);
    const list = repairsOf(db);
    const now = new Date().toISOString();
    const t = { id: newId("sv"), number: nextNumber(list.map((x) => x.number), "SRV"), ...v, status: "received" as const, diagnosis: "", parts: [], history: [{ at: now, status: "received" as const, note: "Barang diterima", by }], createdAt: now };
    list.push(t);
    return t.id;
  });
}

export function updateRepairNotes(id: string, input: { diagnosis: string; serviceFee: number }) {
  writeDB((db) => {
    const t = ticket(db, id);
    if (!partsEditable(t)) throw new Error("Servis sudah selesai: catatan dan biaya tidak bisa diubah");
    if (!Number.isSafeInteger(input.serviceFee) || input.serviceFee < 0) throw new Error("Biaya jasa tidak valid");
    t.diagnosis = input.diagnosis.trim().slice(0, 1000);
    t.serviceFee = input.serviceFee;
  });
}

/** Add a part used (Gudang may do this). Checks free stock in the ticket's warehouse; stock moves when the repair is finished. */
export function addRepairPart(id: string, sku: string, qty: number) {
  writeDB((db) => {
    const t = ticket(db, id);
    if (!partsEditable(t)) throw new Error("Servis sudah selesai: suku cadang tidak bisa diubah");
    const p = db.products.find((x) => x.sku === sku);
    if (!p) throw new Error(`SKU "${sku}" tidak ditemukan`);
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > 999) throw new Error("Jumlah tidak valid");
    const cur = t.parts.find((x) => x.sku === sku);
    const next = cur ? t.parts.map((x) => (x.sku === sku ? { ...x, qty: x.qty + qty } : x)) : [...t.parts, { sku, qty, price: p.price }];
    assertPartsFree(db, { parts: next, warehouseId: t.warehouseId });
    t.parts = next;
  });
}

export function removeRepairPart(id: string, sku: string) {
  writeDB((db) => {
    const t = ticket(db, id);
    if (!partsEditable(t)) throw new Error("Servis sudah selesai: suku cadang tidak bisa diubah");
    t.parts = t.parts.filter((x) => x.sku !== sku);
  });
}

/**
 * Move a ticket along. Finishing it ("repaired") records the service order: parts are deducted from stock
 * (setStatus "completed", with stock movements) and, when something is charged, an invoice is issued.
 */
export async function setRepairStatus(id: string, to: RepairStatus, note: string, by: string) {
  const r = writeDB((db) => {
    const t = ticket(db, id);
    assertTransition(t, to);
    let changed: string[] = [];
    if (to === "repaired") {
      assertPartsFree(db, t);
      const order = serviceOrder(db, t, newId("od"));
      if (order) {
        db.orders.push(order);
        changed = setStatus(db, order, "completed");
        t.serviceOrderId = order.id;
        if (order.total > 0) t.invoiceId = invoiceAll(db, order, by).id;
      }
    }
    t.status = to;
    t.history.push({ at: new Date().toISOString(), status: to, note: note.trim().slice(0, 300) || REPAIR_STATUS_LABEL[to], by });
    return changed;
  });
  if (r.length) await syncStock(r);
}
