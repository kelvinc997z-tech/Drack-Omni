// Repairs & warranty returns (pure): service tickets, allowed status moves, parts, and the service order
// created when a repair is finished (parts leave stock, parts and fee count as revenue on that date).
import { MANUAL_STORE_ID } from "../fulfilment/common";
import { mergeLines, physicalLines } from "../inventory/bundles";
import { expiredQty } from "../inventory/lots";
import { salesList, taxOf } from "../sales/store";
import { computeTax, goodsTotal } from "../sales/tax";
import type { RepairStatus, RepairTicket } from "../sales/types";
import type { DB, Order } from "../types";

export const REPAIR_STATUS_LABEL: Record<RepairStatus, string> = {
  received: "Diterima",
  diagnosis: "Diagnosis",
  waiting_parts: "Tunggu suku cadang",
  repaired: "Selesai diperbaiki",
  returned: "Dikembalikan",
  rejected: "Ditolak",
};
export const REPAIR_STATUS_TONE: Record<RepairStatus, string> = {
  received: "bg-surface-3 text-neutral-strong",
  diagnosis: "bg-info-soft text-info",
  waiting_parts: "bg-warning-soft text-warning",
  repaired: "bg-primary-soft text-primary",
  returned: "bg-success-soft text-success",
  rejected: "bg-danger-soft text-danger",
};
export const REPAIR_FLOW: RepairStatus[] = ["received", "diagnosis", "waiting_parts", "repaired", "returned"];

export const NEXT_STATUS: Record<RepairStatus, RepairStatus[]> = {
  received: ["diagnosis", "rejected"],
  diagnosis: ["waiting_parts", "repaired", "rejected"],
  waiting_parts: ["diagnosis", "repaired", "rejected"],
  repaired: ["returned"],
  returned: [],
  rejected: ["returned"],
};

/** Parts can change until the repair is finished. */
export const partsEditable = (t: RepairTicket) => t.status === "received" || t.status === "diagnosis" || t.status === "waiting_parts";

export function assertTransition(t: RepairTicket, to: RepairStatus) {
  if (!NEXT_STATUS[t.status].includes(to)) throw new Error(`Status ${REPAIR_STATUS_LABEL[t.status]} tidak bisa diubah ke ${REPAIR_STATUS_LABEL[to]}`);
}

/** Free stock of the parts in the ticket's warehouse, or a reason it is short. */
export function assertPartsFree(db: DB, t: Pick<RepairTicket, "parts" | "warehouseId">) {
  for (const [sku, qty] of mergeLines(physicalLines(db, t.parts.map((p) => ({ sku: p.sku, qty: p.qty }))))) {
    const r = db.stock.find((s) => s.sku === sku && s.warehouseId === t.warehouseId);
    const free = r ? r.onHand - r.reserved - expiredQty(db, sku, t.warehouseId) : 0;
    if (free < qty) throw new Error(`Stok ${sku} tinggal ${Math.max(0, free)}, perlu ${qty}`);
  }
}

/** Charges of a ticket: parts are free under warranty; the service fee is what was entered. */
export function repairCharges(db: DB, t: RepairTicket) {
  const parts = t.parts.reduce((a, p) => a + (t.warranty ? 0 : p.price) * p.qty, 0);
  const net = parts + t.serviceFee;
  const s = taxOf(db);
  const tax = s.pkp && net > 0 ? computeTax(net, s) : undefined;
  return { parts, fee: t.serviceFee, net, tax, subtotal: tax ? tax.dpp : net, total: goodsTotal(net, tax) };
}

/**
 * The order recorded when a repair is finished, or null when nothing was used or charged. Parts are item
 * lines (deducted from stock by setStatus "completed"); the fee is a line without SKU. Cost of parts lands
 * in HPP through the normal order cost, so warranty repairs show their cost in the P&L.
 */
export function serviceOrder(db: DB, t: RepairTicket, id: string, now = new Date()): Order | null {
  if (!t.parts.length && t.serviceFee <= 0) return null;
  const ch = repairCharges(db, t);
  const items: Order["items"] = t.parts.map((p) => ({ listingId: "", sku: p.sku, name: db.products.find((x) => x.sku === p.sku)?.name ?? p.sku, qty: p.qty, price: t.warranty ? 0 : p.price }));
  if (t.serviceFee > 0) items.push({ listingId: "", sku: null, name: `Jasa servis ${t.number}`, qty: 1, price: t.serviceFee });
  const c = t.customerId ? salesList(db, "customers").find((x) => x.id === t.customerId) : undefined;
  return {
    id,
    storeId: MANUAL_STORE_ID,
    source: "manual",
    salesChannel: "offline",
    externalOrderId: t.number,
    createdAt: now.toISOString(),
    buyerName: t.customerName,
    buyerPhone: t.customerPhone ? `0${t.customerPhone.replace(/^62/, "")}` : "",
    buyerAddress: c?.addresses[0]?.address ?? "",
    buyerCity: c?.addresses[0]?.city || "-",
    items,
    subtotal: ch.subtotal,
    shippingFee: 0,
    platformFee: 0,
    total: ch.total,
    status: "unpaid",
    courier: "Ambil di toko",
    trackingNo: null,
    warehouseId: t.warehouseId,
    stockReserved: false,
    stockDeducted: false,
    paymentStatus: ch.total > 0 ? "unpaid" : "paid",
    tags: [],
    notes: [],
    sales: { ...(t.customerId ? { customerId: t.customerId } : {}), itemsGross: ch.net, discounts: [], ...(ch.tax ? { tax: ch.tax } : {}), repairId: t.id },
  };
}

export type RepairInput = { customerId: string; customerName: string; customerPhone: string; orderId: string; productSku: string; productName: string; serial: string; complaint: string; warranty: boolean; receivedDate: string; warehouseId: string; serviceFee: number };

export function validateRepair(db: DB, input: RepairInput) {
  let customerId: string | null = input.customerId || null;
  let customerName = input.customerName.trim();
  let customerPhone = input.customerPhone.replace(/\D/g, "");
  if (customerId) {
    const c = salesList(db, "customers").find((x) => x.id === customerId);
    if (!c) throw new Error("Pelanggan tidak ditemukan");
    customerName = c.name;
    customerPhone = c.phone;
  }
  if (!customerName) throw new Error("Isi nama pelanggan atau pilih pelanggan");
  const orderId = input.orderId.trim() || null;
  if (orderId && !db.orders.some((o) => o.id === orderId)) throw new Error("Pesanan asal tidak ditemukan");
  const productSku = input.productSku || null;
  const product = productSku ? db.products.find((p) => p.sku === productSku) : undefined;
  if (productSku && !product) throw new Error(`SKU "${productSku}" tidak ditemukan`);
  const productName = product?.name ?? input.productName.trim();
  if (!productName) throw new Error("Isi nama barang");
  const complaint = input.complaint.trim();
  if (!complaint) throw new Error("Isi keluhan");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.receivedDate)) throw new Error("Tanggal terima tidak valid");
  if (!db.warehouses.some((w) => w.id === input.warehouseId)) throw new Error("Gudang tidak ditemukan");
  if (!Number.isSafeInteger(input.serviceFee) || input.serviceFee < 0) throw new Error("Biaya jasa tidak valid");
  if (!customerId) customerId = null;
  return { customerId, customerName: customerName.slice(0, 80), customerPhone, orderId, productSku, productName: productName.slice(0, 120), serial: input.serial.trim().slice(0, 60), complaint: complaint.slice(0, 1000), warranty: input.warranty, receivedDate: input.receivedDate, warehouseId: input.warehouseId, serviceFee: input.serviceFee };
}
