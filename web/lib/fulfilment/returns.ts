import "server-only";
import { newId, writeDB } from "../db";
import { syncStock } from "../erp";
import type { DB, ReturnCondition, ReturnRequest } from "../types";
import { nextNumber, pushMovement, returnsOf, stockRow } from "./common";

/** Units of each order line already claimed by returns that are not rejected. */
export function returnedQty(db: DB, orderId: string) {
  const out = new Map<number, number>();
  for (const r of db.returns ?? []) {
    if (r.orderId !== orderId || r.status === "rejected") continue;
    for (const it of r.items) out.set(it.line, (out.get(it.line) ?? 0) + it.qty);
  }
  return out;
}

export function canReturn(status: string) {
  return status === "shipped" || status === "completed";
}

export type NewReturnInput = {
  orderId: string;
  /** Per order line index: quantity to return (0 = not returned) and its condition. */
  lines: { index: number; qty: number; condition: ReturnCondition }[];
  reason: string;
  note?: string;
  refundAmount: number;
};

export function createReturn(input: NewReturnInput): ReturnRequest {
  return writeDB((db) => {
    const order = db.orders.find((o) => o.id === input.orderId);
    if (!order) throw new Error("Pesanan tidak ditemukan");
    if (!canReturn(order.status)) throw new Error("Retur hanya untuk pesanan yang sudah dikirim atau selesai");
    if (!input.reason.trim()) throw new Error("Alasan retur wajib diisi");
    if (!Number.isInteger(input.refundAmount) || input.refundAmount < 0) throw new Error("Nominal refund tidak valid");
    const done = returnedQty(db, order.id);
    const items: ReturnRequest["items"] = [];
    let maxRefund = 0;
    for (const l of input.lines) {
      if (l.qty === 0) continue;
      const line = order.items[l.index];
      if (!line) throw new Error("Baris pesanan tidak ditemukan");
      if (!Number.isInteger(l.qty) || l.qty < 0) throw new Error("Jumlah retur tidak valid");
      const left = line.qty - (done.get(l.index) ?? 0);
      if (l.qty > left) throw new Error(`Jumlah retur ${line.sku ?? line.name} melebihi sisa yang bisa diretur (${left})`);
      if (l.condition !== "sellable" && l.condition !== "damaged") throw new Error("Kondisi barang tidak valid");
      items.push({ line: l.index, sku: line.sku, name: line.name, qty: l.qty, price: line.price, condition: l.condition });
      maxRefund += l.qty * line.price;
    }
    if (!items.length) throw new Error("Pilih minimal satu barang yang diretur");
    if (input.refundAmount > maxRefund + order.shippingFee) throw new Error("Refund melebihi nilai barang yang diretur");
    const list = returnsOf(db);
    const r: ReturnRequest = {
      id: newId("rt"),
      number: nextNumber("RT", list.map((x) => x.number)),
      orderId: order.id,
      createdAt: new Date().toISOString(),
      status: "requested",
      reason: input.reason.trim(),
      note: (input.note ?? "").trim(),
      items,
      refundAmount: input.refundAmount,
      warehouseId: order.warehouseId,
    };
    list.push(r);
    return r;
  });
}

/**
 * Goods arrived at the warehouse. Sellable units go back on hand in the order's warehouse
 * (movement reason "return"); damaged units stay logged on the return and are not restocked.
 * `conditions` lets the checker override the condition per item on arrival.
 */
export async function receiveReturn(id: string, conditions?: ReturnCondition[]) {
  const skus = writeDB((db) => {
    const r = returnsOf(db).find((x) => x.id === id);
    if (!r) throw new Error("Retur tidak ditemukan");
    if (r.status !== "requested") throw new Error("Retur ini sudah diproses");
    const order = db.orders.find((o) => o.id === r.orderId);
    if (!db.warehouses.some((w) => w.id === r.warehouseId)) throw new Error("Gudang retur tidak ditemukan");
    const changed: string[] = [];
    r.items.forEach((it, k) => {
      const c = conditions?.[k];
      if (c === "sellable" || c === "damaged") it.condition = c;
      if (it.condition !== "sellable" || !it.sku || !db.products.some((p) => p.sku === it.sku)) return;
      stockRow(db, it.sku, r.warehouseId).onHand += it.qty;
      pushMovement(db, { sku: it.sku, warehouseId: r.warehouseId, delta: it.qty, reason: "return", note: `Retur ${r.number}${order ? ` (pesanan ${order.externalOrderId})` : ""}` }, newId);
      changed.push(it.sku);
    });
    r.status = "received";
    r.receivedAt = new Date().toISOString();
    return changed;
  });
  if (skus.length) await syncStock(skus);
  return skus;
}

/** Refund settled: close the return. `refundAmount` may be corrected at this point. */
export function completeReturn(id: string, refundAmount?: number) {
  writeDB((db) => {
    const r = returnsOf(db).find((x) => x.id === id);
    if (!r) throw new Error("Retur tidak ditemukan");
    if (r.status !== "received") throw new Error("Retur harus diterima di gudang dulu");
    if (refundAmount !== undefined) {
      if (!Number.isInteger(refundAmount) || refundAmount < 0) throw new Error("Nominal refund tidak valid");
      r.refundAmount = refundAmount;
    }
    r.status = "completed";
    r.closedAt = new Date().toISOString();
  });
}

/** Reject a request before any goods are restocked. */
export function rejectReturn(id: string, note?: string) {
  writeDB((db) => {
    const r = returnsOf(db).find((x) => x.id === id);
    if (!r) throw new Error("Retur tidak ditemukan");
    if (r.status !== "requested") throw new Error("Hanya retur berstatus Diajukan yang bisa ditolak");
    r.status = "rejected";
    r.refundAmount = 0;
    r.closedAt = new Date().toISOString();
    if (note?.trim()) r.note = r.note ? `${r.note}\nDitolak: ${note.trim()}` : `Ditolak: ${note.trim()}`;
  });
}
