// Profit & loss for a period, per sales unit (each store, POS, manual orders) and per month.
import { countsAsSale, orderCost } from "../analytics";
import { dayKey } from "../format";
import { isManual } from "../fulfilment/common";
import type { DB, Order } from "../types";
import { toCsv } from "./csv";
import { feeTotal, POS_STORE_ID } from "./settlement";

export type PnlLine = {
  revenue: number;
  cogs: number;
  fees: number;
  /** Expected payout minus what the marketplace actually paid (positive = paid short). */
  payoutDiff: number;
  refunds: number;
  expenses: number;
  grossProfit: number;
  net: number;
  orders: number;
};

export type PnlUnit = { id: string; name: string; kind: "store" | "pos" | "manual" | "general" } & PnlLine;

const empty = (): Omit<PnlLine, "grossProfit" | "net"> => ({ revenue: 0, cogs: 0, fees: 0, payoutDiff: 0, refunds: 0, expenses: 0, orders: 0 });

function finish(l: Omit<PnlLine, "grossProfit" | "net">): PnlLine {
  const grossProfit = l.revenue - l.cogs - l.fees;
  return { ...l, grossProfit, net: grossProfit - l.payoutDiff - l.refunds - l.expenses };
}

export const monthKey = (d: Date | string) => dayKey(d).slice(0, 7);

const inRange = (iso: string, from: Date, to: Date) => {
  const t = new Date(iso).getTime();
  return t >= from.getTime() && t <= to.getTime();
};

function unitOf(o: Order) {
  if (o.pos) return POS_STORE_ID;
  if (isManual(o)) return "manual";
  return o.storeId;
}

/**
 * Laba bersih = omzet - HPP - biaya marketplace - selisih pencairan - refund retur - pengeluaran.
 * Omzet is the order subtotal (after POS discounts, without shipping). Marketplace fees come from
 * the payout record when there is one, otherwise from the order's estimated platform fee.
 * Refunds count completed returns by close date; sellable returned goods go back to stock, so
 * their cost is taken off HPP. Expenses without a store land in "Umum".
 */
export function buildPnl(db: DB, from: Date, to: Date) {
  const payoutByOrder = new Map((db.payouts ?? []).map((p) => [p.orderId, p]));
  const units = new Map<string, ReturnType<typeof empty>>();
  const months = new Map<string, ReturnType<typeof empty>>();
  const get = (m: Map<string, ReturnType<typeof empty>>, k: string) => {
    let v = m.get(k);
    if (!v) m.set(k, (v = empty()));
    return v;
  };
  const add = (unit: string, at: string, f: (l: ReturnType<typeof empty>) => void) => {
    f(get(units, unit));
    f(get(months, monthKey(at)));
  };

  for (const o of db.orders) {
    if (!countsAsSale(o) || !inRange(o.createdAt, from, to)) continue;
    const p = payoutByOrder.get(o.id);
    const fees = p ? feeTotal(p.fees) : o.platformFee;
    const diff = p && p.actual !== null ? p.expected - p.actual : 0;
    const cogs = orderCost(db, o);
    add(unitOf(o), o.createdAt, (l) => {
      l.revenue += o.subtotal;
      l.cogs += cogs;
      l.fees += fees;
      l.payoutDiff += diff;
      l.orders += 1;
    });
  }

  for (const r of db.returns ?? []) {
    if (r.status !== "completed") continue;
    const at = r.closedAt ?? r.createdAt;
    if (!inRange(at, from, to)) continue;
    const o = db.orders.find((x) => x.id === r.orderId);
    const restocked = r.items.reduce((a, i) => a + (i.condition === "sellable" && i.sku ? (db.products.find((p) => p.sku === i.sku)?.cost ?? 0) * i.qty : 0), 0);
    add(o ? unitOf(o) : "general", at, (l) => {
      l.refunds += r.refundAmount;
      l.cogs -= restocked;
    });
  }

  const fromKey = dayKey(from), toKey = dayKey(to);
  for (const e of db.expenses ?? []) {
    if (e.date < fromKey || e.date > toKey) continue;
    add(e.storeId ?? "general", `${e.date}T12:00:00+07:00`, (l) => {
      l.expenses += e.amount;
    });
  }

  const name = (id: string): Pick<PnlUnit, "name" | "kind"> => {
    if (id === POS_STORE_ID) return { name: "Kasir (POS)", kind: "pos" };
    if (id === "manual") return { name: "Pesanan manual", kind: "manual" };
    if (id === "general") return { name: "Umum (tanpa toko)", kind: "general" };
    return { name: db.stores.find((s) => s.id === id)?.name ?? "(toko dihapus)", kind: "store" };
  };
  const order = [...db.stores.map((s) => s.id), POS_STORE_ID, "manual", "general"];
  const ids = [...new Set([...db.stores.map((s) => s.id), ...units.keys()])].sort((a, b) => {
    const ia = order.indexOf(a), ib = order.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const perUnit: PnlUnit[] = ids.map((id) => ({ id, ...name(id), ...finish(units.get(id) ?? empty()) }));

  const total = finish(
    perUnit.reduce((a, u) => {
      for (const k of Object.keys(a) as (keyof ReturnType<typeof empty>)[]) a[k] += u[k];
      return a;
    }, empty()),
  );

  // Every month in the range, including empty ones, so the chart has no gaps.
  const monthly: ({ month: string } & PnlLine)[] = [];
  const cur = new Date(`${fromKey.slice(0, 7)}-01T00:00:00Z`);
  const last = toKey.slice(0, 7);
  for (let guard = 0; guard < 120; guard++) {
    const k = cur.toISOString().slice(0, 7);
    if (k > last) break;
    monthly.push({ month: k, ...finish(months.get(k) ?? empty()) });
    cur.setUTCMonth(cur.getUTCMonth() + 1);
  }
  return { perUnit, total, monthly };
}

export type Pnl = ReturnType<typeof buildPnl>;

const HEAD = ["omzet", "hpp", "biaya_marketplace", "laba_kotor", "selisih_pencairan", "refund_retur", "pengeluaran", "laba_bersih", "pesanan"];
const cols = (l: PnlLine) => [l.revenue, l.cogs, l.fees, l.grossProfit, l.payoutDiff, l.refunds, l.expenses, l.net, l.orders];

export function pnlCsv(p: Pnl, fromKey: string, toKey: string) {
  return toCsv([
    [`Laba rugi ${fromKey} sampai ${toKey}`],
    ["unit", ...HEAD],
    ...p.perUnit.map((u) => [u.name, ...cols(u)]),
    ["TOTAL", ...cols(p.total)],
    [],
    ["bulan", ...HEAD],
    ...p.monthly.map((m) => [m.month, ...cols(m)]),
  ]);
}
