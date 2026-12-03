import "server-only";
import { newId, writeDB } from "../db";
import { setStatus, syncStock } from "../erp";
import { mergeLines, physicalLines } from "../inventory/bundles";
import { expiredQty } from "../inventory/lots";
import { applyCheckout } from "../sales/checkout";
import type { DB, ManualSalesChannel, Order, OrderItem, PaymentStatus, TagColor } from "../types";
import { isManual, MANUAL_STORE_ID, nextNumber, SALES_CHANNEL_LABEL, TAG_COLORS, tagsOf } from "./common";

/**
 * Throws unless the warehouse has enough free stock (on hand minus reserved) for the items.
 * Bundles are checked on their components, the same lines setStatus reserves. Units in expired lots are not free.
 */
function assertFree(db: DB, items: Pick<OrderItem, "sku" | "qty" | "components">[], warehouseId: string, where: string) {
  for (const [sku, qty] of mergeLines(physicalLines(db, items))) {
    const r = db.stock.find((s) => s.sku === sku && s.warehouseId === warehouseId);
    const expired = expiredQty(db, sku, warehouseId);
    const free = r ? r.onHand - r.reserved - expired : 0;
    if (free < qty) throw new Error(`Stok ${sku} di ${where} tinggal ${Math.max(0, free)}${expired ? ` (${expired} unit di lot kedaluwarsa tidak dihitung)` : ""}`);
  }
}

export type ManualOrderInput = {
  buyerName: string;
  buyerPhone: string;
  buyerAddress: string;
  buyerCity: string;
  salesChannel: ManualSalesChannel;
  warehouseId: string;
  courier: string;
  shippingFee: number;
  paymentStatus: PaymentStatus;
  items: { sku: string; qty: number; price: number }[];
  note?: string;
  tags?: string[];
  author?: string;
  /** Customer, voucher, points (lib/sales/checkout.ts). allowOverride: keep typed prices over the pricelist (default true for lib callers; the action passes the role). */
  sales?: { customerId?: string; voucherCode?: string; redeemPoints?: number; allowOverride?: boolean };
};

/**
 * Create an order sold outside the marketplaces. It starts as "unpaid" and, when it is
 * paid or COD, goes through changeOrderStatus like any marketplace order, so stock is
 * reserved by the same code path (and later deducted when handed to the courier).
 */
export async function createManualOrder(input: ManualOrderInput): Promise<Order> {
  const order = writeDB((db) => {
    const buyerName = input.buyerName.trim();
    if (!buyerName) throw new Error("Nama pembeli wajib diisi");
    if (input.buyerPhone && !/^[+0-9][0-9\s-]{6,19}$/.test(input.buyerPhone.trim())) throw new Error("Nomor HP tidak valid");
    if (!(input.salesChannel in SALES_CHANNEL_LABEL)) throw new Error("Sumber penjualan tidak valid");
    if (!["paid", "unpaid", "cod"].includes(input.paymentStatus)) throw new Error("Status pembayaran tidak valid");
    if (!db.warehouses.some((w) => w.id === input.warehouseId)) throw new Error("Gudang tidak ditemukan");
    if (!Number.isInteger(input.shippingFee) || input.shippingFee < 0) throw new Error("Ongkir tidak valid");
    if (!input.items.length) throw new Error("Tambahkan minimal satu produk");

    const merged = new Map<string, { sku: string; qty: number; price: number }>();
    for (const it of input.items) {
      if (!db.products.some((p) => p.sku === it.sku)) throw new Error(`SKU "${it.sku}" tidak ditemukan`);
      if (!Number.isInteger(it.qty) || it.qty < 1) throw new Error(`Jumlah ${it.sku} tidak valid`);
      if (!Number.isInteger(it.price) || it.price < 0) throw new Error(`Harga ${it.sku} tidak valid`);
      const cur = merged.get(`${it.sku}|${it.price}`);
      if (cur) cur.qty += it.qty;
      else merged.set(`${it.sku}|${it.price}`, { ...it });
    }
    const items = [...merged.values()];

    const reserve = input.paymentStatus !== "unpaid";
    if (reserve) assertFree(db, items, input.warehouseId, "gudang ini");
    const known = new Set(tagsOf(db).map((t) => t.id));
    const subtotal = items.reduce((a, i) => a + i.qty * i.price, 0);
    const now = new Date().toISOString();
    const o: Order = {
      id: newId("od"),
      storeId: MANUAL_STORE_ID,
      source: "manual",
      salesChannel: input.salesChannel,
      externalOrderId: nextNumber("MNL", db.orders.filter(isManual).map((x) => x.externalOrderId)),
      createdAt: now,
      buyerName,
      buyerPhone: input.buyerPhone.trim(),
      buyerAddress: input.buyerAddress.trim(),
      buyerCity: input.buyerCity.trim() || "-",
      items: items.map((i) => ({ listingId: "", sku: i.sku, name: db.products.find((p) => p.sku === i.sku)!.name, qty: i.qty, price: i.price })),
      subtotal,
      shippingFee: input.shippingFee,
      platformFee: 0,
      total: subtotal + input.shippingFee,
      status: "unpaid",
      courier: input.courier.trim() || "Kurir toko",
      trackingNo: null,
      warehouseId: input.warehouseId,
      stockReserved: false,
      stockDeducted: false,
      paymentStatus: input.paymentStatus,
      tags: (input.tags ?? []).filter((t) => known.has(t)),
      notes: input.note?.trim() ? [{ id: newId("nt"), at: now, author: input.author ?? "Admin", text: input.note.trim() }] : [],
    };
    applyCheckout(db, o, { ...input.sales, name: buyerName, phone: o.buyerPhone, address: o.buyerAddress, city: input.buyerCity, useItemPrices: true, allowOverride: input.sales?.allowOverride ?? true });
    db.orders.push(o);
    // Reserve in the same locked write as the stock check, so no other sale can take the units in between.
    const changed = reserve ? setStatus(db, o, "to_process") : [];
    return { order: o, changed };
  });
  if (order.changed.length) await syncStock(order.changed);
  return order.order;
}

/** Buyer of a manual order paid (transfer received): reserve stock and queue it for processing. */
export async function markManualPaid(id: string) {
  const changed = writeDB((db) => {
    const o = db.orders.find((x) => x.id === id);
    if (!o) throw new Error("Pesanan tidak ditemukan");
    if (!isManual(o)) throw new Error("Status bayar pesanan marketplace mengikuti marketplace");
    if (o.status !== "unpaid") throw new Error("Pesanan ini sudah dibayar atau diproses");
    assertFree(db, o.items, o.warehouseId, "gudang pesanan");
    o.paymentStatus = "paid";
    return setStatus(db, o, "to_process");
  });
  if (changed.length) await syncStock(changed);
}

export function addOrderNote(id: string, text: string, author: string) {
  const t = text.trim();
  if (!t) throw new Error("Catatan kosong");
  if (t.length > 1000) throw new Error("Catatan maksimal 1000 karakter");
  writeDB((db) => {
    const o = db.orders.find((x) => x.id === id);
    if (!o) throw new Error("Pesanan tidak ditemukan");
    (o.notes ??= []).push({ id: newId("nt"), at: new Date().toISOString(), author: author || "Admin", text: t });
  });
}

export function deleteOrderNote(id: string, noteId: string) {
  writeDB((db) => {
    const o = db.orders.find((x) => x.id === id);
    if (o?.notes) o.notes = o.notes.filter((n) => n.id !== noteId);
  });
}

export function toggleOrderTag(id: string, tagId: string) {
  return writeDB((db) => {
    const o = db.orders.find((x) => x.id === id);
    if (!o) throw new Error("Pesanan tidak ditemukan");
    if (!tagsOf(db).some((t) => t.id === tagId)) throw new Error("Tag tidak ditemukan");
    const tags = (o.tags ??= []);
    const on = !tags.includes(tagId);
    o.tags = on ? [...tags, tagId] : tags.filter((t) => t !== tagId);
    return on;
  });
}

/** Add the tag to every given order (bulk). */
export function tagOrders(ids: string[], tagId: string) {
  return writeDB((db) => {
    if (!tagsOf(db).some((t) => t.id === tagId)) throw new Error("Tag tidak ditemukan");
    let n = 0;
    for (const o of db.orders) {
      if (!ids.includes(o.id)) continue;
      const tags = (o.tags ??= []);
      if (!tags.includes(tagId)) {
        tags.push(tagId);
        n++;
      }
    }
    return n;
  });
}

export function createTag(name: string, color: TagColor) {
  const n = name.trim();
  if (!n || n.length > 24) throw new Error("Nama tag 1–24 karakter");
  if (!TAG_COLORS.includes(color)) throw new Error("Warna tag tidak valid");
  return writeDB((db) => {
    const tags = tagsOf(db);
    if (tags.some((t) => t.name.toLowerCase() === n.toLowerCase())) throw new Error(`Tag "${n}" sudah ada`);
    const t = { id: newId("tg"), name: n, color };
    tags.push(t);
    return t;
  });
}

export function deleteTag(tagId: string) {
  writeDB((db) => {
    db.orderTags = tagsOf(db).filter((t) => t.id !== tagId);
    for (const o of db.orders) if (o.tags?.includes(tagId)) o.tags = o.tags.filter((t) => t !== tagId);
  });
}
