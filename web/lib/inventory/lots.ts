import { dayKey } from "../format";
import type { DB, LotPick, Order, StockLot } from "../types";

// Batch/lot and expiry tracking (pure: works on the DB object it is given, no I/O).
//
// Only products with `trackLots` keep lots. For them the stock row (sku × warehouse) stays the source of
// on-hand and reserved, and the lots split that on-hand by lot number:
//   Σ lot.qty (sku, warehouse) = stockRow.onHand            (kept by every operation that moves stock)
// A lot is expired when its expiry date is before today (Asia/Jakarta) or it was marked expired by hand.
// Expired lots stay on hand (they must be counted and written off) but are not sellable:
//   available = onHand − reserved − expired qty              (stockOf, bundle stock, marketplace push)
// Picking and shipping take lots FEFO: earliest expiry first, unknown expiry last, expired lots only when
// nothing else is left (the shortfall is still booked so on-hand and lots never drift apart).
// Products without `trackLots` never touch this module and behave exactly as before.

export const EXPIRY_WINDOWS = [30, 60, 90] as const;

// dayKey goes through Intl with a time zone, which is slow on hot paths (stockOf per listing): cache per minute.
let todayCache = { minute: -1, day: "" };
export function today(now: Date | number = Date.now()) {
  const ms = typeof now === "number" ? now : now.getTime();
  const minute = Math.floor(ms / 60000);
  if (minute !== todayCache.minute) todayCache = { minute, day: dayKey(new Date(ms)) };
  return todayCache.day;
}

export const lotsOf = (db: DB): StockLot[] => (db.lots ??= []);
export const listLots = (db: DB): StockLot[] => db.lots ?? [];

export function isTracked(db: DB, sku: string | null | undefined) {
  if (!sku) return false;
  return !!db.products.find((p) => p.sku === sku)?.trackLots;
}

export function isExpired(lot: Pick<StockLot, "expiry" | "expiredAt">, day: string) {
  return !!lot.expiredAt || (lot.expiry !== null && lot.expiry < day);
}

/** Days until the expiry date (0 = expires today, negative = past); null without a date. */
export function daysToExpiry(lot: Pick<StockLot, "expiry">, day: string) {
  if (!lot.expiry) return null;
  return Math.round((Date.parse(`${lot.expiry}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86400000);
}

export type LotState = "expired" | "expiring" | "ok" | "unknown";
export function lotState(lot: Pick<StockLot, "expiry" | "expiredAt">, day: string, windowDays = 30): LotState {
  if (isExpired(lot, day)) return "expired";
  const d = daysToExpiry(lot, day);
  if (d === null) return "unknown";
  return d <= windowDays ? "expiring" : "ok";
}

export const LOT_STATE_LABEL: Record<LotState, string> = { expired: "Kedaluwarsa", expiring: "Segera kedaluwarsa", ok: "Aman", unknown: "Tanpa tanggal" };

export function lotsFor(db: DB, sku: string, warehouseId?: string) {
  return listLots(db).filter((l) => l.sku === sku && (!warehouseId || l.warehouseId === warehouseId) && l.qty > 0);
}

/** FEFO order: earliest expiry first, unknown expiry last, then oldest receipt, then lot number. */
export function fefoSort(lots: StockLot[]) {
  return [...lots].sort((a, b) => (a.expiry ?? "9999-99-99").localeCompare(b.expiry ?? "9999-99-99") || a.receivedAt.localeCompare(b.receivedAt) || a.lotNo.localeCompare(b.lotNo));
}

/** Units in expired lots (not sellable), for one warehouse or all. 0 for untracked products. */
export function expiredQty(db: DB, sku: string, warehouseId?: string, day?: string) {
  if (!db.lots?.length) return 0;
  let n = 0;
  for (const l of db.lots) {
    if (l.sku !== sku || l.qty <= 0 || (warehouseId && l.warehouseId !== warehouseId)) continue;
    if (isExpired(l, day ?? (day = today()))) n += l.qty;
  }
  return n && isTracked(db, sku) ? n : 0;
}

/**
 * FEFO suggestion for picking `qty` units: sellable lots only. `short` = units no sellable lot covers.
 * Used by the pick list; shipping uses takeFefo (same order, falls back to expired lots).
 */
export function fefoPlan(db: DB, sku: string, warehouseId: string, qty: number, day = today()) {
  const picks: { lotNo: string; expiry: string | null; qty: number }[] = [];
  let left = qty;
  for (const l of fefoSort(lotsFor(db, sku, warehouseId).filter((x) => !isExpired(x, day)))) {
    if (left <= 0) break;
    const n = Math.min(left, l.qty);
    picks.push({ lotNo: l.lotNo, expiry: l.expiry, qty: n });
    left -= n;
  }
  return { picks, short: Math.max(0, left) };
}

export function findLot(db: DB, sku: string, warehouseId: string, lotNo: string) {
  const key = lotNo.trim().toUpperCase();
  return listLots(db).find((l) => l.sku === sku && l.warehouseId === warehouseId && l.lotNo.toUpperCase() === key);
}

/** Validate a lot number typed or scanned. */
export function cleanLotNo(raw: string) {
  const v = raw.trim().toUpperCase();
  if (!v) throw new Error("Nomor batch/lot wajib diisi untuk produk yang dilacak");
  if (!/^[A-Z0-9][A-Z0-9._/-]{0,29}$/.test(v)) throw new Error(`Nomor lot "${raw.trim()}" tidak valid (huruf, angka, . _ / -, maks. 30 karakter)`);
  return v;
}

/** Validate an expiry date (YYYY-MM-DD). Empty → null when allowed. */
export function cleanExpiry(raw: string | null | undefined, { required = true } = {}) {
  const v = (raw ?? "").trim();
  if (!v) {
    if (required) throw new Error("Tanggal kedaluwarsa wajib diisi untuk produk yang dilacak");
    return null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`)) || new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) !== v) throw new Error(`Tanggal kedaluwarsa "${v}" tidak valid`);
  return v;
}

/** Add units to a lot (created on first use). A known lot must keep its expiry date. */
export function addToLot(db: DB, input: { sku: string; warehouseId: string; lotNo: string; expiry: string | null; qty: number; at?: string }) {
  if (input.qty <= 0) return;
  const lotNo = cleanLotNo(input.lotNo);
  const lot = findLot(db, input.sku, input.warehouseId, lotNo) ?? listLots(db).find((l) => l.sku === input.sku && l.lotNo === lotNo);
  if (lot && lot.expiry !== input.expiry && input.expiry !== null && lot.expiry !== null) {
    throw new Error(`Lot ${lotNo} ${input.sku} sudah tercatat dengan kedaluwarsa ${lot.expiry}, bukan ${input.expiry}`);
  }
  const here = findLot(db, input.sku, input.warehouseId, lotNo);
  if (here) {
    here.qty += input.qty;
    if (here.expiry === null && input.expiry) here.expiry = input.expiry;
    return here;
  }
  const created: StockLot = { sku: input.sku, warehouseId: input.warehouseId, lotNo, expiry: input.expiry ?? lot?.expiry ?? null, qty: input.qty, receivedAt: input.at ?? new Date().toISOString(), ...(lot?.expiredAt ? { expiredAt: lot.expiredAt } : {}) };
  lotsOf(db).push(created);
  return created;
}

function prune(db: DB) {
  if (db.lots) db.lots = db.lots.filter((l) => l.qty > 0);
}

/** Take units from one named lot. Throws when the lot does not hold enough. */
export function takeFromLot(db: DB, sku: string, warehouseId: string, lotNo: string, qty: number): LotPick[] {
  const lot = findLot(db, sku, warehouseId, lotNo);
  if (!lot || lot.qty < qty) throw new Error(`Lot ${lotNo.trim().toUpperCase()} ${sku} hanya berisi ${lot?.qty ?? 0}, perlu ${qty}`);
  lot.qty -= qty;
  prune(db);
  return [{ sku, lotNo: lot.lotNo, expiry: lot.expiry, qty }];
}

/**
 * Take `qty` units FEFO: sellable lots first, then expired ones. Never throws: units no lot covers are
 * returned as `short` (data that drifted, e.g. tracking switched on mid-way) so shipping always works.
 */
export function takeFefo(db: DB, sku: string, warehouseId: string, qty: number, day = today(), { sellableOnly = false } = {}) {
  const all = fefoSort(lotsFor(db, sku, warehouseId));
  const order = [...all.filter((l) => !isExpired(l, day)), ...(sellableOnly ? [] : all.filter((l) => isExpired(l, day)))];
  const picks: LotPick[] = [];
  let left = qty;
  for (const l of order) {
    if (left <= 0) break;
    const n = Math.min(left, l.qty);
    l.qty -= n;
    left -= n;
    picks.push({ sku, lotNo: l.lotNo, expiry: l.expiry, qty: n });
  }
  prune(db);
  return { picks, short: Math.max(0, left) };
}

export const picksNote = (picks: LotPick[]) => (picks.length ? `lot ${picks.map((p) => `${p.lotNo}×${p.qty}`).join(", ")}` : "");

/** Shipping an order line of a tracked SKU: FEFO, recorded on the order. Returns the lot note for the movement. */
export function shipLots(db: DB, order: Order, sku: string, qty: number, day = today()) {
  if (!isTracked(db, sku)) return "";
  const { picks } = takeFefo(db, sku, order.warehouseId, qty, day);
  if (picks.length) (order.lotPicks ??= []).push(...picks);
  return picksNote(picks);
}

/**
 * Returned goods of a tracked SKU go back to the lots they left in (newest pick first); anything not
 * covered by a recorded pick goes to lot RETUR-<yymmdd> without a date.
 */
export function returnLots(db: DB, order: Order | undefined, sku: string, warehouseId: string, qty: number, now = new Date()) {
  if (!isTracked(db, sku) || qty <= 0) return "";
  let left = qty;
  const back: string[] = [];
  const picks = (order?.lotPicks ?? []).filter((p) => p.sku === sku).reverse();
  for (const p of picks) {
    if (left <= 0) break;
    const n = Math.min(left, p.qty);
    addToLot(db, { sku, warehouseId, lotNo: p.lotNo, expiry: p.expiry, qty: n, at: now.toISOString() });
    back.push(`${p.lotNo}×${n}`);
    left -= n;
  }
  if (left > 0) {
    const lotNo = `RETUR-${dayKey(now).slice(2).replace(/-/g, "")}`;
    addToLot(db, { sku, warehouseId, lotNo, expiry: null, qty: left, at: now.toISOString() });
    back.push(`${lotNo}×${left}`);
  }
  return `lot ${back.join(", ")}`;
}

/** Move units between warehouses lot by lot (named lot, else FEFO sellable lots). Returns the picks. */
export function transferLots(db: DB, input: { sku: string; from: string; to: string; qty: number; lotNo?: string }, day = today()) {
  if (!isTracked(db, input.sku)) return [];
  // Snapshot first: taking a lot to 0 prunes it, and its expired mark must travel with the goods.
  const source = lotsFor(db, input.sku, input.from).map((l) => ({ ...l }));
  let picks: LotPick[];
  // Named lot, else FEFO (sellable lots first; expired lots keep their expired status at the destination).
  if (input.lotNo) picks = takeFromLot(db, input.sku, input.from, input.lotNo, input.qty);
  else picks = takeFefo(db, input.sku, input.from, input.qty, day).picks;
  for (const p of picks) {
    const src = source.find((l) => l.lotNo === p.lotNo);
    const lot = addToLot(db, { sku: input.sku, warehouseId: input.to, lotNo: p.lotNo, expiry: p.expiry, qty: p.qty });
    if (lot && src?.expiredAt) lot.expiredAt = src.expiredAt;
  }
  return picks;
}

/** Lot for stock added by hand without a lot number: MANUAL-<yymmdd>, no expiry (shown as "Tanpa tanggal"). */
export const manualLotNo = (now = new Date()) => `MANUAL-${dayKey(now).slice(2).replace(/-/g, "")}`;

/**
 * Manual adjustment of a tracked SKU. Returns the on-hand delta and an `apply` callback that changes the
 * lots, so the caller can check the reserved floor first.
 *   in:  into the named lot (expiry required when the lot is new); without a lot into MANUAL-<yymmdd>
 *   out: named lot, else FEFO (sellable lots first)
 *   set: named lot → that lot's quantity; without a lot → total on hand (surplus to MANUAL, shortage FEFO)
 * Receiving a PO is stricter: lot and expiry are required there (lib/inventory/purchasing.ts).
 */
export function planLotAdjust(db: DB, input: { sku: string; warehouseId: string; mode: "in" | "out" | "set"; qty: number; lotNo?: string; expiry?: string | null }, day = today()) {
  const lotNo = input.lotNo?.trim() ? cleanLotNo(input.lotNo) : "";
  if (!lotNo && (input.mode === "in" || input.mode === "set")) {
    const onHand = db.stock.find((s) => s.sku === input.sku && s.warehouseId === input.warehouseId)?.onHand ?? 0;
    const delta = input.mode === "in" ? input.qty : input.qty - onHand;
    const manual = manualLotNo();
    return {
      delta,
      lotNo: delta >= 0 ? manual : "FEFO",
      apply: () => {
        if (delta > 0) addToLot(db, { sku: input.sku, warehouseId: input.warehouseId, lotNo: manual, expiry: null, qty: delta });
        else if (delta < 0) takeFefo(db, input.sku, input.warehouseId, -delta, day);
      },
    };
  }
  if (input.mode === "in") {
    const known = findLot(db, input.sku, input.warehouseId, lotNo);
    const expiry = known?.expiry ?? cleanExpiry(input.expiry ?? "");
    return { delta: input.qty, lotNo, apply: () => void addToLot(db, { sku: input.sku, warehouseId: input.warehouseId, lotNo, expiry, qty: input.qty }) };
  }
  if (input.mode === "out") {
    if (lotNo) {
      const lot = findLot(db, input.sku, input.warehouseId, lotNo);
      if (!lot || lot.qty < input.qty) throw new Error(`Lot ${lotNo} ${input.sku} hanya berisi ${lot?.qty ?? 0}`);
      return { delta: -input.qty, lotNo, apply: () => void takeFromLot(db, input.sku, input.warehouseId, lotNo, input.qty) };
    }
    const plan = fefoPlan(db, input.sku, input.warehouseId, input.qty, day);
    return { delta: -input.qty, lotNo: plan.picks.map((p) => p.lotNo).join(", ") || "FEFO", apply: () => void takeFefo(db, input.sku, input.warehouseId, input.qty, day) };
  }
  const lot = findLot(db, input.sku, input.warehouseId, lotNo);
  const expiry = lot ? lot.expiry : cleanExpiry(input.expiry ?? "");
  const delta = input.qty - (lot?.qty ?? 0);
  return {
    delta,
    lotNo,
    apply: () => {
      if (lot) {
        lot.qty = input.qty;
        prune(db);
      } else addToLot(db, { sku: input.sku, warehouseId: input.warehouseId, lotNo, expiry, qty: input.qty });
    },
  };
}

/** On-hand not covered by any lot (should be 0; >0 when tracking was switched on with stock). */
export function untrackedQty(db: DB, sku: string, warehouseId: string) {
  const onHand = db.stock.find((s) => s.sku === sku && s.warehouseId === warehouseId)?.onHand ?? 0;
  return onHand - lotsFor(db, sku, warehouseId).reduce((a, l) => a + l.qty, 0);
}

/** Switching tracking on: stock already on hand goes into lot AWAL-<yymmdd> without a date, per warehouse. */
export function openingLots(db: DB, sku: string, now = new Date()) {
  const lotNo = `AWAL-${dayKey(now).slice(2).replace(/-/g, "")}`;
  for (const w of db.warehouses) {
    const gap = untrackedQty(db, sku, w.id);
    if (gap > 0) addToLot(db, { sku, warehouseId: w.id, lotNo, expiry: null, qty: gap, at: now.toISOString() });
  }
}

export type ExpiryRow = StockLot & { name: string; state: LotState; days: number | null; warehouseName: string; value: number };

/** Lots with stock that are expired or expire within `windowDays`, soonest first. */
export function expiryReport(db: DB, windowDays: number, day = today()): ExpiryRow[] {
  const rows: ExpiryRow[] = [];
  for (const l of listLots(db)) {
    if (l.qty <= 0) continue;
    const p = db.products.find((x) => x.sku === l.sku);
    if (!p?.trackLots) continue;
    const state = lotState(l, day, windowDays);
    if (state !== "expired" && state !== "expiring") continue;
    rows.push({ ...l, name: p.name, state, days: daysToExpiry(l, day), warehouseName: db.warehouses.find((w) => w.id === l.warehouseId)?.name ?? l.warehouseId, value: Math.round(l.qty * p.cost) });
  }
  return rows.sort((a, b) => Number(b.state === "expired") - Number(a.state === "expired") || (a.expiry ?? "").localeCompare(b.expiry ?? "") || a.sku.localeCompare(b.sku));
}

/** Dashboard alert counts: expired lots with stock and lots expiring within 30 days. */
export function expiryAlert(db: DB, day = today()) {
  const rows = expiryReport(db, 30, day);
  return { expired: rows.filter((r) => r.state === "expired").length, expiring: rows.filter((r) => r.state === "expiring").length, expiredUnits: rows.filter((r) => r.state === "expired").reduce((a, r) => a + r.qty, 0) };
}
