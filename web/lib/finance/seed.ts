import { MANUAL_STORE_ID } from "../fulfilment/common";
import type { DB, Order, PaymentMethod } from "../types";
import { demoExpenses } from "./expenses";
import { syncPayouts } from "./settlement";

/**
 * Demo data for finance and POS, run at the end of buildSeed: a few past POS sales (already
 * reflected in the initial stock, like the historic marketplace orders), one month of
 * expenses, and payout records for shipped/completed marketplace orders. Deterministic.
 */
export function withFinance(now: Date, db: DB): DB {
  const day = 86400000;
  const sales: { daysAgo: number; lines: [string, number][]; discount: number; payment: PaymentMethod; cash?: number }[] = [
    { daysAgo: 9, lines: [["KAO-BSC-HTM-L", 2], ["KOS-ANKLE-3P", 1]], discount: 0, payment: "cash", cash: 160000 },
    { daysAgo: 7, lines: [["HIJ-VOAL-MOCCA", 3]], discount: 10000, payment: "qris" },
    { daysAgo: 5, lines: [["TAS-TOTE-CNV", 1], ["TOP-BUCKET-HTM", 1]], discount: 0, payment: "cash", cash: 130000 },
    { daysAgo: 3, lines: [["KMJ-OXF-PTH-L", 1]], discount: 9000, payment: "card" },
    { daysAgo: 2, lines: [["GMS-RAYON-SAGE", 1], ["HIJ-VOAL-MOCCA", 1]], discount: 0, payment: "transfer" },
    { daysAgo: 1, lines: [["KAO-BSC-NAV-L", 1]], discount: 0, payment: "cash", cash: 100000 },
  ];
  sales.forEach((s, i) => {
    const at = new Date(now.getTime() - s.daysAgo * day - (3 + i) * 3600000);
    const items = s.lines
      .map(([sku, qty]) => ({ p: db.products.find((x) => x.sku === sku), qty }))
      .filter((x) => x.p)
      .map(({ p, qty }) => ({ listingId: "", sku: p!.sku, name: p!.name, qty, price: p!.price }));
    if (!items.length) return;
    const gross = items.reduce((a, it) => a + it.price * it.qty, 0);
    const total = gross - s.discount;
    const receiptNo = `POS-${at.toISOString().slice(2, 10).replace(/-/g, "")}-${String(i + 1).padStart(3, "0")}`;
    const order: Order = {
      id: `od_pos_${i + 1}`,
      storeId: MANUAL_STORE_ID,
      externalOrderId: receiptNo,
      createdAt: at.toISOString(),
      buyerName: "Pelanggan umum",
      buyerCity: "Jakarta",
      items,
      subtotal: total,
      shippingFee: 0,
      platformFee: 0,
      total,
      status: "completed",
      courier: "Ambil di toko",
      trackingNo: null,
      warehouseId: "wh_jkt",
      stockReserved: false,
      stockDeducted: true,
      source: "manual",
      salesChannel: "offline",
      paymentStatus: "paid",
      pos: { receiptNo, cashier: "Akun Demo", payment: s.payment, gross, discount: s.discount, cashReceived: s.cash ?? total, change: s.cash ? s.cash - total : 0 },
    };
    db.orders.push(order);
  });

  db.expenses = demoExpenses(now, db.stores.map((s) => s.id));
  db.payouts = [];
  syncPayouts(db, now);
  for (const p of db.payouts) p.createdAt = db.orders.find((o) => o.id === p.orderId)?.createdAt ?? p.createdAt;
  return db;
}
