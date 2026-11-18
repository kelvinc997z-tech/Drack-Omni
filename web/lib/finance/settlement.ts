// Marketplace payout reconciliation. Pure functions (no db import) so the seed can use them.
import type { Channel, DB, Order, Payout, PayoutFees, PayoutStatus } from "../types";

/** P&L unit key for POS sales (POS orders are manual orders with a `pos` record). */
export const POS_STORE_ID = "pos";

export const FEE_LABEL: Record<keyof PayoutFees, string> = {
  commission: "Komisi / biaya admin",
  service: "Biaya layanan",
  shippingSubsidy: "Ongkir ditanggung penjual",
  sellerVoucher: "Voucher penjual",
  transaction: "Biaya transaksi",
  tax: "Pajak (PPh 22)",
};
export const FEE_KEYS = Object.keys(FEE_LABEL) as (keyof PayoutFees)[];

export const PAYOUT_STATUS_LABEL: Record<PayoutStatus, string> = { pending: "Menunggu", settled: "Cair", mismatch: "Selisih" };

/**
 * Demo fee rates per channel, as a share of the order subtotal. Illustrative numbers for the
 * simulation only; live mode should read the real breakdown from each marketplace's escrow API.
 */
export const DEMO_FEE_RATES: Record<Channel, { commission: number; service: number; transaction: number; tax: number }> = {
  shopee: { commission: 0.065, service: 0.02, transaction: 0.01, tax: 0.005 },
  tiktok: { commission: 0.06, service: 0.018, transaction: 0.01, tax: 0.005 },
  tokopedia: { commission: 0.055, service: 0.02, transaction: 0.01, tax: 0.005 },
};

/** Days between delivery and the funds reaching the seller balance (demo). */
const SETTLE_DAYS = 3;
const DAY = 86400000;

function hashSeed(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function rngFor(key: string) {
  let seed = hashSeed(key);
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const feeTotal = (f: PayoutFees) => FEE_KEYS.reduce((a, k) => a + f[k], 0);

/** Positive = marketplace paid less than expected. Null while nothing has been paid. */
export const payoutDiff = (p: Payout) => (p.actual === null ? null : p.expected - p.actual);

/** Fee breakdown for an order, deterministic per order id so re-running gives the same numbers. */
export function demoFees(order: Order, channel: Channel): PayoutFees {
  const r = DEMO_FEE_RATES[channel];
  const rnd = rngFor(`fees:${order.id}`);
  const s = order.subtotal;
  return {
    commission: Math.round(s * r.commission),
    service: Math.round(s * r.service),
    shippingSubsidy: rnd() < 0.3 ? Math.min(order.shippingFee, 5000) : 0,
    sellerVoucher: rnd() < 0.2 ? Math.min(Math.round(s * 0.05), 15000) : 0,
    transaction: Math.round(s * r.transaction),
    tax: Math.round(s * r.tax),
  };
}

/** Status from the amounts: equal = cair, different = selisih (until the seller accepts it). */
export function statusFor(expected: number, actual: number | null, resolved = false): PayoutStatus {
  if (actual === null) return "pending";
  return actual === expected || resolved ? "settled" : "mismatch";
}

export function isMismatch(p: Payout) {
  return p.status === "mismatch";
}

const eligible = (o: Order) => !o.pos && !o.source && (o.status === "shipped" || o.status === "completed");

/**
 * Bring payout records in line with orders (demo marketplace settlement feed):
 *  - shipped or completed marketplace orders get a record with the expected amount (menunggu)
 *  - completed orders past the settlement delay are paid; about 1 in 12 is paid short (selisih)
 *  - records of orders that were cancelled before payment are removed
 * Records the seller already edited (note, manual actual) are left alone.
 */
export function syncPayouts(db: DB, now = new Date()) {
  const payouts = (db.payouts ??= []);
  const byOrder = new Map(payouts.map((p) => [p.orderId, p]));
  const orders = new Map(db.orders.map((o) => [o.id, o]));
  let created = 0, paid = 0, removed = 0;

  for (let i = payouts.length - 1; i >= 0; i--) {
    const p = payouts[i];
    const o = orders.get(p.orderId);
    if (p.actual === null && (!o || o.status === "cancelled")) {
      payouts.splice(i, 1);
      byOrder.delete(p.orderId);
      removed++;
    }
  }

  for (const o of db.orders) {
    if (!eligible(o)) continue;
    const channel = db.stores.find((s) => s.id === o.storeId)?.channel;
    if (!channel) continue;
    let p = byOrder.get(o.id);
    if (!p) {
      const fees = demoFees(o, channel);
      p = {
        id: `po_${o.id}`,
        orderId: o.id,
        storeId: o.storeId,
        gross: o.subtotal,
        fees,
        expected: o.subtotal - feeTotal(fees),
        actual: null,
        status: "pending",
        createdAt: now.toISOString(),
        settledAt: null,
        note: "",
      };
      payouts.push(p);
      byOrder.set(o.id, p);
      created++;
    }
    const due = new Date(o.createdAt).getTime() + SETTLE_DAYS * DAY <= now.getTime();
    if (p.actual === null && !p.note && o.status === "completed" && due) {
      const rnd = rngFor(`paid:${o.id}`);
      const short = rnd() < 1 / 12 ? (2 + Math.floor(rnd() * 20)) * 500 : 0;
      p.actual = p.expected - short;
      p.status = statusFor(p.expected, p.actual);
      p.settledAt = new Date(Math.min(now.getTime(), new Date(o.createdAt).getTime() + (SETTLE_DAYS + 2) * DAY)).toISOString();
      paid++;
    }
  }
  return { created, paid, removed };
}

/** Record what actually arrived in the seller balance. */
export function recordActual(p: Payout, actual: number, note: string, now = new Date()) {
  if (!Number.isInteger(actual) || actual < 0) throw new Error("Nominal pencairan tidak valid");
  p.actual = actual;
  p.resolved = false;
  p.status = statusFor(p.expected, actual);
  p.settledAt = now.toISOString();
  if (note) p.note = note;
}

/** Accept a mismatch after review; the note says why (e.g. "Klaim ongkir ditolak"). */
export function resolveMismatch(p: Payout, note: string) {
  if (p.status !== "mismatch") throw new Error("Hanya pencairan berstatus Selisih yang bisa ditandai selesai");
  if (!note.trim()) throw new Error("Tulis catatan penyebab selisih");
  p.resolved = true;
  p.status = "settled";
  p.note = note.trim();
}

export type PayoutRow = Payout & { externalOrderId: string; storeName: string; channel: Channel | null; orderDate: string; diff: number | null };

export function payoutRows(db: DB): PayoutRow[] {
  return (db.payouts ?? []).map((p) => {
    const o = db.orders.find((x) => x.id === p.orderId);
    const st = db.stores.find((s) => s.id === p.storeId);
    return { ...p, externalOrderId: o?.externalOrderId ?? p.orderId, storeName: st?.name ?? "(toko dihapus)", channel: st?.channel ?? null, orderDate: o?.createdAt ?? p.createdAt, diff: payoutDiff(p) };
  });
}

export function payoutSummary(rows: Payout[]) {
  const sum = (f: (p: Payout) => number) => rows.reduce((a, p) => a + f(p), 0);
  return {
    count: rows.length,
    expected: sum((p) => p.expected),
    received: sum((p) => p.actual ?? 0),
    pending: sum((p) => (p.actual === null ? p.expected : 0)),
    fees: sum((p) => feeTotal(p.fees)),
    mismatchCount: rows.filter(isMismatch).length,
    mismatchAmount: sum((p) => (isMismatch(p) ? payoutDiff(p) ?? 0 : 0)),
  };
}

export type PayoutFilter = { status?: string; store?: string; q?: string };

/** Filter used by the payouts page and its CSV export. Mismatches first, then newest orders. */
export function filterPayoutRows(rows: PayoutRow[], f: PayoutFilter) {
  const q = (f.q ?? "").trim().toLowerCase();
  return rows
    .filter((p) => (!f.status || f.status === "all" || p.status === f.status) && (!f.store || p.storeId === f.store) && (!q || `${p.externalOrderId} ${p.note}`.toLowerCase().includes(q)))
    .sort((a, b) => Number(isMismatch(b)) - Number(isMismatch(a)) || b.orderDate.localeCompare(a.orderDate));
}

export function payoutsCsv(rows: PayoutRow[]) {
  return [
    ["tanggal_pesanan", "toko", "no_pesanan", "omzet", ...FEE_KEYS.map((k) => k), "total_potongan", "diharapkan", "diterima", "selisih", "status", "tanggal_cair", "catatan"],
    ...rows.map((p) => [p.orderDate, p.storeName, p.externalOrderId, p.gross, ...FEE_KEYS.map((k) => p.fees[k]), feeTotal(p.fees), p.expected, p.actual ?? "", p.diff ?? "", PAYOUT_STATUS_LABEL[p.status] + (p.resolved ? " (selisih dicatat)" : ""), p.settledAt ?? "", p.note]),
  ];
}

/** Shipped/completed marketplace orders that have no payout record yet. */
export function missingPayoutCount(db: DB) {
  const have = new Set((db.payouts ?? []).map((p) => p.orderId));
  return db.orders.filter((o) => eligible(o) && !have.has(o.id) && db.stores.some((s) => s.id === o.storeId)).length;
}
