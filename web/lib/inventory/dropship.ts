import "server-only";
import { newId, writeDB } from "../db";
import type { DB, DropshipSetting, Order, PurchaseOrder } from "../types";
import { requireInt } from "./ledger";
import { nextNumber, purchaseOrdersOf, suppliersOf } from "./store";
import { suggestedCost } from "./supplier-prices";

// Dropshipping. A product with `dropship` is shipped by its supplier straight to the buyer:
//  - When an order is first reserved, its dropship lines get the supplier frozen on the item
//    (freezeComponents) and physicalLines skips them, so own stock is never reserved or deducted.
//  - Instead every such line is appended to the supplier's open draft dropship PO (one per supplier),
//    one PO line per order line (`orderId`), and the declared quantity goes down by the units sold.
//  - The seller places the PO as usual, the supplier ships, and the seller records the resi per order.
//    That books a receipt without stock movement, so the supplier payable follows the shipped value.
//  - Cancelling the order removes its lines from the PO (still unshipped) and gives the quantity back.
//  - The marketplace push for a dropship SKU is the quantity set for it (pushQty in lib/erp.ts).

export const dropshipOf = (db: DB, sku: string | null | undefined) => (sku ? db.products.find((p) => p.sku === sku)?.dropship ?? null : null);

export const isDropshipPo = (po: PurchaseOrder) => !!po.dropship;

/** Open draft dropship PO of a supplier, created on first use. */
function draftFor(db: DB, supplierId: string, warehouseId: string) {
  const list = purchaseOrdersOf(db);
  let po = list.find((p) => p.dropship && p.status === "draft" && p.supplierId === supplierId);
  if (!po) {
    po = {
      id: newId("po"),
      number: nextNumber(list.map((p) => p.number), "PO"),
      supplierId,
      warehouseId,
      status: "draft",
      createdAt: new Date().toISOString(),
      orderedAt: null,
      expectedAt: null,
      closedAt: null,
      note: "Dropship: pemasok mengirim langsung ke pembeli",
      lines: [],
      receipts: [],
      dropship: { orderIds: [] },
    };
    list.push(po);
  }
  return po;
}

/** Called by setStatus when an order is first reserved: dropship lines go to their supplier's draft PO. */
export function queueDropshipLines(db: DB, order: Order) {
  for (const it of order.items) {
    if (!it.dropship || !it.sku) continue;
    const supplierId = it.dropship;
    if (!suppliersOf(db).some((s) => s.id === supplierId)) continue;
    const already = purchaseOrdersOf(db).some((p) => p.dropship && p.status !== "cancelled" && p.lines.some((l) => l.orderId === order.id && l.sku === it.sku));
    if (already) continue;
    const po = draftFor(db, supplierId, order.warehouseId);
    po.lines.push({ sku: it.sku, qty: it.qty, unitCost: suggestedCost(db, supplierId, it.sku).unitCost, receivedQty: 0, orderId: order.id });
    if (!po.dropship!.orderIds.includes(order.id)) po.dropship!.orderIds.push(order.id);
    const d = db.products.find((p) => p.sku === it.sku)?.dropship;
    if (d) d.qty = Math.max(0, d.qty - it.qty);
  }
}

/** Called by setStatus on cancel: unshipped lines of the order leave their dropship PO and the quantity comes back. */
export function cancelDropshipLines(db: DB, order: Order) {
  for (const po of purchaseOrdersOf(db)) {
    if (!po.dropship || po.status === "cancelled" || po.status === "received") continue;
    const mine = po.lines.filter((l) => l.orderId === order.id && l.receivedQty === 0);
    if (!mine.length) continue;
    po.lines = po.lines.filter((l) => !mine.includes(l));
    po.dropship.orderIds = po.dropship.orderIds.filter((id) => id !== order.id);
    for (const l of mine) {
      const d = db.products.find((p) => p.sku === l.sku)?.dropship;
      if (d && d.supplierId === po.supplierId) d.qty += l.qty;
    }
    if (po.status !== "draft") po.note = `${po.note}${po.note ? "\n" : ""}Pesanan ${order.externalOrderId} dibatalkan: barisnya dihapus. Kabari pemasok.`.trim();
    if (!po.lines.length && po.status === "draft") {
      po.status = "cancelled";
      po.closedAt = new Date().toISOString();
    } else if (po.status !== "draft" && po.lines.every((l) => l.receivedQty >= l.qty)) {
      po.status = po.lines.length ? "received" : "cancelled";
      po.closedAt = new Date().toISOString();
    }
  }
}

/** Orders a dropship PO ships, with what was recorded so far. */
export function dropshipOrders(db: DB, po: PurchaseOrder) {
  return (po.dropship?.orderIds ?? []).map((id) => {
    const order = db.orders.find((o) => o.id === id);
    const lines = po.lines.filter((l) => l.orderId === id);
    const shipment = po.receipts.find((r) => r.dropship?.orderId === id)?.dropship ?? null;
    return { id, order, lines, shipment };
  });
}

/** Mark a product as dropship from a supplier (null switches it off). */
export function setDropship(sku: string, input: { supplierId: string; qty: number; source: DropshipSetting["source"] } | null) {
  return writeDB((db) => {
    const p = db.products.find((x) => x.sku === sku);
    if (!p) throw new Error(`SKU "${sku}" tidak ditemukan`);
    if (input === null) {
      delete p.dropship;
      return null;
    }
    if (p.bundle?.length) throw new Error("Bundle tidak bisa dropship; atur dropship di produk komponennya");
    if (db.products.some((b) => b.bundle?.some((c) => c.sku === sku))) throw new Error(`${sku} dipakai di bundle, jadi tidak bisa dropship`);
    if ((db.boms ?? []).some((b) => b.sku === sku || b.components.some((c) => c.sku === sku))) throw new Error(`${sku} dipakai di resep produksi, jadi tidak bisa dropship`);
    if (!suppliersOf(db).some((s) => s.id === input.supplierId)) throw new Error("Pilih pemasok dropship");
    requireInt(input.qty, 0, "Stok dropship");
    if (input.source !== "manual" && input.source !== "supplier") throw new Error("Sumber stok tidak dikenal");
    // Orders that already hold own stock for this SKU must finish first, or their release would miss.
    if (!p.dropship) {
      const open = db.orders.find((o) => o.stockReserved && !o.stockDeducted && o.items.some((i) => i.sku === sku && !i.dropship));
      if (open) throw new Error(`Pesanan ${open.externalOrderId} masih memesan stok sendiri untuk ${sku}. Kirim atau batalkan dulu, lalu ubah ke dropship.`);
    }
    p.dropship = { supplierId: input.supplierId, qty: input.qty, source: input.source, updatedAt: new Date().toISOString() };
    return p.dropship;
  });
}

/**
 * The supplier shipped an order: record the courier and resi. Books a receipt on the PO without stock
 * movement (the payable follows it) and puts the resi on the order when it has none.
 */
export function recordDropshipShipment(poId: string, input: { orderId: string; trackingNo: string; courier: string }, author: string) {
  return writeDB((db) => {
    const po = purchaseOrdersOf(db).find((p) => p.id === poId);
    if (!po?.dropship) throw new Error("PO dropship tidak ditemukan");
    if (po.status === "draft") throw new Error("Pesan PO ke pemasok dulu, lalu catat resi setelah pemasok mengirim");
    if (po.status === "cancelled") throw new Error("PO ini dibatalkan");
    const trackingNo = input.trackingNo.trim().toUpperCase();
    if (!/^[A-Z0-9-]{6,40}$/.test(trackingNo)) throw new Error("No. resi tidak valid (6–40 huruf/angka)");
    const courier = input.courier.trim().slice(0, 40);
    const lines = po.lines.filter((l) => l.orderId === input.orderId && l.receivedQty < l.qty);
    if (!lines.length) throw new Error("Pesanan ini sudah tercatat dikirim atau tidak ada di PO");
    const at = new Date().toISOString();
    for (const l of lines) l.receivedQty = l.qty;
    po.receipts.push({ id: newId("rcv"), at, warehouseId: po.warehouseId, note: `Dikirim pemasok, resi ${trackingNo}`, lines: lines.map((l) => ({ sku: l.sku, qty: l.qty, unitCost: l.unitCost })), dropship: { orderId: input.orderId, trackingNo, courier } });
    po.status = po.lines.every((l) => l.receivedQty >= l.qty) ? "received" : "partial";
    if (po.status === "received") po.closedAt = at;
    const order = db.orders.find((o) => o.id === input.orderId);
    if (order) {
      if (!order.trackingNo) order.trackingNo = trackingNo;
      (order.notes ??= []).push({ id: newId("note"), at, author, text: `Dropship: dikirim pemasok${courier ? ` via ${courier}` : ""}, resi ${trackingNo} (${po.number})` });
    }
    return po.status;
  });
}

/** Update the quantity the supplier declared (or the seller typed) for a dropship SKU. */
export function setDropshipQty(sku: string, qty: number, source: DropshipSetting["source"]) {
  return writeDB((db) => {
    const p = db.products.find((x) => x.sku === sku);
    if (!p?.dropship) throw new Error(`${sku} bukan produk dropship`);
    p.dropship.qty = requireInt(qty, 0, "Stok dropship");
    p.dropship.source = source === "supplier" ? "supplier" : "manual";
    p.dropship.updatedAt = new Date().toISOString();
  });
}
