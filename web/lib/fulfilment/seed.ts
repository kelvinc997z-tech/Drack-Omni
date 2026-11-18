import type { DB, Order, OrderTag } from "../types";
import { MANUAL_STORE_ID } from "./common";

/**
 * Demo data for fulfilment: order tags and notes, manual orders, returns and a pick wave.
 * Runs at the end of buildSeed and keeps the stock invariants (reserved = open paid orders,
 * listing stock = available) intact. Deterministic: no randomness, ids derived from indexes.
 */
export function withFulfilment(now: Date, db: DB): DB {
  const day = 86400000;
  const iso = (ms: number) => new Date(ms).toISOString();
  const ymd = (ms: number) => iso(ms).slice(2, 10).replace(/-/g, "");

  const tags: OrderTag[] = [
    { id: "tg_vip", name: "VIP", color: "primary" },
    { id: "tg_prio", name: "Prioritas", color: "warning" },
    { id: "tg_drop", name: "Dropship", color: "info" },
    { id: "tg_reseller", name: "Reseller", color: "success" },
  ];
  db.orderTags = tags;

  const open = db.orders.filter((o) => o.status === "to_process");
  open.slice(0, 2).forEach((o) => (o.tags = ["tg_prio"]));
  db.orders.forEach((o, i) => {
    if (i % 23 === 5) o.tags = [...(o.tags ?? []), "tg_vip"];
    if (i % 31 === 9) o.tags = [...(o.tags ?? []), "tg_drop"];
  });
  if (open[0]) open[0].notes = [{ id: "nt_seed_1", at: iso(now.getTime() - 2 * 3600000), author: "Admin Gudang", text: "Pembeli minta dibungkus bubble wrap tebal." }];

  const product = (sku: string) => db.products.find((p) => p.sku === sku)!;
  const manual = (n: number, daysAgo: number, o: Partial<Order> & Pick<Order, "items" | "status" | "buyerName" | "buyerCity">): Order => {
    const subtotal = o.items.reduce((a, i) => a + i.qty * i.price, 0);
    const shippingFee = o.shippingFee ?? 15000;
    const at = now.getTime() - daysAgo * day - 3 * 3600000;
    return {
      id: `od_manual_${n}`,
      storeId: MANUAL_STORE_ID,
      source: "manual",
      externalOrderId: `MNL-${ymd(at)}-${String(n).padStart(3, "0")}`,
      createdAt: iso(at),
      subtotal,
      shippingFee,
      platformFee: 0,
      total: subtotal + shippingFee,
      courier: "JNE Reguler",
      trackingNo: null,
      warehouseId: "wh_jkt",
      stockReserved: false,
      stockDeducted: false,
      ...o,
    };
  };
  const line = (sku: string, qty: number) => ({ listingId: "", sku, name: product(sku).name, qty, price: product(sku).price });
  const manuals = [
    manual(1, 6, { status: "completed", salesChannel: "whatsapp", paymentStatus: "paid", buyerName: "Ratna Hidayat", buyerPhone: "0812-3456-7781", buyerAddress: "Jl. Kenanga No. 12, Tebet", buyerCity: "Jakarta Selatan", items: [line("GMS-RAYON-SAGE", 2), line("HIJ-VOAL-MOCCA", 3)], trackingNo: "JNE260000000101", stockDeducted: true, tags: ["tg_reseller"] }),
    manual(2, 0, { status: "to_process", salesChannel: "instagram", paymentStatus: "paid", buyerName: "Dimas Pratama", buyerPhone: "0857-1122-3344", buyerAddress: "Perum Griya Asri Blok C3", buyerCity: "Depok", items: [line("KAO-BSC-HTM-L", 2), line("TOP-BUCKET-HTM", 1)], tags: ["tg_vip"], notes: [{ id: "nt_seed_2", at: iso(now.getTime() - 3600000), author: "Admin", text: "Order via DM Instagram, minta dikirim hari ini." }] }),
    manual(3, 0, { status: "unpaid", salesChannel: "offline", paymentStatus: "unpaid", buyerName: "Toko Berkah Jaya", buyerPhone: "0821-9988-7766", buyerAddress: "Pasar Baru Lt. 2 No. 41", buyerCity: "Bandung", items: [line("KOS-ANKLE-3P", 10)], courier: "Ambil sendiri", shippingFee: 0, tags: ["tg_reseller"] }),
  ];
  for (const o of manuals) {
    if (o.status === "to_process") {
      for (const it of o.items) {
        const r = db.stock.find((s) => s.sku === it.sku && s.warehouseId === o.warehouseId)!;
        r.reserved += it.qty;
        if (r.onHand < r.reserved) r.onHand = r.reserved;
      }
      o.stockReserved = true;
    }
    db.orders.push(o);
  }

  // Returns: one still on its way to the warehouse, one closed as damaged (never restocked).
  const done = db.orders.filter((o) => o.status === "completed" && o.items.every((i) => i.sku));
  const r1 = done[done.length - 3], r2 = done[done.length - 8];
  db.returns = [];
  if (r1) db.returns.push({
    id: "rt_seed_1", number: `RT-${ymd(now.getTime() - day)}-001`, orderId: r1.id, createdAt: iso(now.getTime() - day), status: "requested",
    reason: "Ukuran tidak sesuai", note: "Pembeli kirim balik via J&T", warehouseId: r1.warehouseId, refundAmount: r1.items[0].price,
    items: [{ line: 0, sku: r1.items[0].sku, name: r1.items[0].name, qty: 1, price: r1.items[0].price, condition: "sellable" }],
  });
  if (r2) {
    const it = r2.items[0];
    db.returns.push({
      id: "rt_seed_2", number: `RT-${ymd(now.getTime() - 4 * day)}-001`, orderId: r2.id, createdAt: iso(now.getTime() - 4 * day), status: "completed",
      reason: "Barang rusak saat diterima", note: "", warehouseId: r2.warehouseId, refundAmount: it.price * it.qty,
      receivedAt: iso(now.getTime() - 3 * day), closedAt: iso(now.getTime() - 2 * day),
      items: [{ line: 0, sku: it.sku, name: it.name, qty: it.qty, price: it.price, condition: "damaged" }],
    });
  }

  // An open pick wave with a few orders waiting to be picked.
  const waveOrders = db.orders.filter((o) => o.status === "to_process" && !o.id.startsWith("od_manual")).slice(2, 6).map((o) => o.id);
  db.waves = waveOrders.length ? [{ id: "wv_seed_1", number: `WV-${ymd(now.getTime())}-001`, createdAt: iso(now.getTime() - 1800000), orderIds: waveOrders, status: "open", pickedLines: [] }] : [];

  // Keep marketplaces in sync with the new reservations.
  for (const l of db.listings) {
    if (!l.sku) continue;
    l.stock = db.stock.filter((s) => s.sku === l.sku).reduce((a, s) => a + s.onHand - s.reserved, 0);
  }
  return db;
}
