import "server-only";
import { readDB, writeDB } from "../db";
import { processOrders } from "../erp";
import type { Order } from "../types";
import { orderStoreName } from "./common";
import { matchOrder, PACKABLE, packLines, verifyPacking, type PackCounts, type PackLine } from "./packing";

export type PackOrder = {
  id: string;
  externalOrderId: string;
  trackingNo: string | null;
  status: Order["status"];
  buyerName: string;
  buyerCity: string;
  courier: string;
  storeName: string;
  packedAt: string | null;
  lines: PackLine[];
};

export function lookupPackOrder(code: string): { order?: PackOrder; error?: string } {
  const db = readDB();
  const o = matchOrder(db.orders, code);
  if (!o) return { error: `Pesanan atau resi "${code.trim()}" tidak ditemukan` };
  if (!PACKABLE.includes(o.status)) return { error: `Pesanan ${o.externalOrderId} berstatus ${o.status === "unpaid" ? "Belum Bayar" : o.status === "cancelled" ? "Dibatalkan" : "sudah dikirim"}, tidak bisa di-packing` };
  const lines = packLines(o, db.products);
  if (lines.some((l) => !l.sku)) return { error: `Pesanan ${o.externalOrderId} punya produk yang belum di-mapping ke SKU. Mapping dulu di halaman Listing.` };
  return {
    order: {
      id: o.id,
      externalOrderId: o.externalOrderId,
      trackingNo: o.trackingNo,
      status: o.status,
      buyerName: o.buyerName,
      buyerCity: o.buyerCity,
      courier: o.courier,
      storeName: orderStoreName(db, o),
      packedAt: o.packedAt ?? null,
      lines,
    },
  };
}

/**
 * Verify the scanned counts again on the server, mark the order packed and, when it
 * still needs shipment arranged ("Perlu Diproses"), run the normal processOrders flow.
 */
export async function completePacking(orderId: string, counts: PackCounts) {
  const db = readDB();
  const o = db.orders.find((x) => x.id === orderId);
  if (!o) throw new Error("Pesanan tidak ditemukan");
  if (!PACKABLE.includes(o.status)) throw new Error("Pesanan ini tidak dalam antrean packing");
  const v = verifyPacking(packLines(o, db.products), counts);
  if (!v.complete) {
    if (v.missing.length) throw new Error(`Belum lengkap: ${v.missing.map((m) => `${m.name} kurang ${m.left}`).join(", ")}`);
    throw new Error("Jumlah scan melebihi pesanan");
  }
  writeDB((db) => {
    // Re-check under the lock: the order may have been cancelled or shipped since it was scanned.
    const x = db.orders.find((y) => y.id === orderId);
    if (!x || x.status !== o.status) throw new Error("Status pesanan berubah saat dipacking, scan ulang pesanannya");
    x.packedAt = new Date().toISOString();
  });
  let trackingNo = o.trackingNo;
  let processed = false;
  if (o.status === "to_process") {
    const [r] = await processOrders([orderId]);
    if (r?.error) throw new Error(`Sudah dipacking, tapi atur pengiriman gagal: ${r.error}`);
    trackingNo = r?.trackingNo ?? trackingNo;
    processed = true;
  }
  return { trackingNo, processed, externalOrderId: o.externalOrderId };
}
