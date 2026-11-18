import { channelOf, countsAsSale, orderCost, ordersInRange, summarize, topProducts } from "./analytics";
import { dayKey } from "./format";
import { isManual, orderStoreName } from "./fulfilment/common";
import type { DB } from "./types";

export function parseRange(from?: string, to?: string) {
  const now = new Date();
  const toKey = to && /^\d{4}-\d{2}-\d{2}$/.test(to) ? to : dayKey(now);
  const fromKey = from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : dayKey(new Date(now.getTime() - 29 * 86400000));
  // Interpret as whole days in Asia/Jakarta (UTC+7).
  return { fromKey, toKey, from: new Date(`${fromKey}T00:00:00+07:00`), to: new Date(`${toKey}T23:59:59.999+07:00`) };
}

export function buildReport(db: DB, from: Date, to: Date) {
  const orders = ordersInRange(db, from, to);
  const perStore = db.stores.map((s) => ({ store: s, ...summarize(db, orders.filter((o) => o.storeId === s.id)) }));
  // POS sales are manual orders with a `pos` record; they get their own "POS" row.
  const manual = summarize(db, orders.filter((o) => isManual(o) && !o.pos));
  const pos = summarize(db, orders.filter((o) => !!o.pos));
  return { orders, total: summarize(db, orders), perStore, manual, pos, products: topProducts(db, orders, 1000) };
}

const esc = (v: unknown) => {
  let s = String(v ?? "");
  // Neutralize spreadsheet formulas (CSV injection) in text cells such as buyer names.
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function ordersCsv(db: DB, from: Date, to: Date) {
  const head = ["tanggal", "toko", "channel", "no_pesanan", "status", "pembeli", "kota", "sku", "produk", "qty", "harga", "subtotal_pesanan", "ongkir", "biaya_platform", "hpp", "laba_kotor", "kurir", "resi"];
  const lines = [head.join(",")];
  for (const o of ordersInRange(db, from, to)) {
    const cost = orderCost(db, o);
    const profit = countsAsSale(o) ? o.subtotal - o.platformFee - cost : 0;
    o.items.forEach((i, k) => {
      lines.push([
        o.createdAt, orderStoreName(db, o), o.pos ? "pos" : channelOf(db, o), o.externalOrderId, o.status, o.buyerName, o.buyerCity, i.sku ?? "", i.name, i.qty, i.price,
        k === 0 ? o.subtotal : "", k === 0 ? o.shippingFee : "", k === 0 ? o.platformFee : "", k === 0 ? cost : "", k === 0 ? profit : "", o.courier, o.trackingNo ?? "",
      ].map(esc).join(","));
    });
  }
  return "﻿" + lines.join("\n");
}
