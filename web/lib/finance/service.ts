import "server-only";
import { newId, writeDB } from "../db";
import { setStatus, syncStock } from "../erp";
import { MANUAL_STORE_ID, nextNumber } from "../fulfilment/common";
import { validateSale, type PosInput } from "../pos/sale";
import { applyCheckout } from "../sales/checkout";
import type { DB, Order } from "../types";
import { validateExpense } from "./expenses";
import { recordActual, resolveMismatch, syncPayouts } from "./settlement";

const payoutsOf = (db: DB) => (db.payouts ??= []);
const expensesOf = (db: DB) => (db.expenses ??= []);

function findPayout(db: DB, id: string) {
  const p = payoutsOf(db).find((x) => x.id === id);
  if (!p) throw new Error("Data pencairan tidak ditemukan");
  return p;
}

/** Demo settlement feed: create/settle payout records from the current orders. */
export function pullPayouts() {
  return writeDB((db) => syncPayouts(db));
}

export function recordPayout(id: string, actual: number, note: string) {
  return writeDB((db) => {
    const p = findPayout(db, id);
    recordActual(p, actual, note);
    return p.status;
  });
}

export function resolvePayout(id: string, note: string) {
  writeDB((db) => resolveMismatch(findPayout(db, id), note));
}

export function addExpense(input: { date: string; category: string; amount: number; note: string; storeId: string | null }, createdBy: string) {
  writeDB((db) => {
    const e = validateExpense(db, input);
    expensesOf(db).push({ id: newId("ex"), ...e, createdAt: new Date().toISOString(), createdBy });
  });
}

export function deleteExpense(id: string) {
  writeDB((db) => {
    const list = expensesOf(db);
    const i = list.findIndex((e) => e.id === id);
    if (i < 0) throw new Error("Pengeluaran tidak ditemukan");
    list.splice(i, 1);
  });
}

/**
 * Complete a POS sale: a manual "offline" order that is completed at once. Stock is deducted
 * through the same status logic as marketplace orders (movement per SKU, bundles expanded),
 * then mapped listings are re-synced.
 */
export async function posCheckout(input: PosInput, cashier: string) {
  const { id, changed } = writeDB((db) => {
    // The cash check runs after pricing: promos, vouchers, points and PPN change the total.
    const { items, totals, payment } = validateSale(db, input, { skipCashCheck: true });
    const wh = db.warehouses.find((w) => w.id === input.warehouseId)!;
    const receiptNo = nextNumber("POS", db.orders.filter((o) => o.pos).map((o) => o.pos!.receiptNo));
    const order: Order = {
      id: newId("od"),
      storeId: MANUAL_STORE_ID,
      externalOrderId: receiptNo,
      createdAt: new Date().toISOString(),
      buyerName: input.customer.trim().slice(0, 60) || "Pelanggan umum",
      buyerCity: wh.city,
      items,
      subtotal: totals.total,
      shippingFee: 0,
      platformFee: 0,
      total: totals.total,
      status: "unpaid",
      courier: "Ambil di toko",
      trackingNo: null,
      warehouseId: wh.id,
      stockReserved: false,
      stockDeducted: false,
      source: "manual",
      salesChannel: "offline",
      paymentStatus: "paid",
      pos: {
        receiptNo,
        cashier,
        payment,
        gross: totals.gross,
        discount: totals.discount,
        cashReceived: payment === "cash" ? input.cashReceived : totals.total,
        change: payment === "cash" ? totals.change : 0,
      },
    };
    const priced = applyCheckout(db, order, { ...input.sales, name: input.customer, manualDiscount: totals.discount, allowOverride: input.sales?.allowOverride ?? false });
    if (payment === "cash" && (!Number.isInteger(input.cashReceived) || input.cashReceived < order.total)) throw new Error("Uang diterima kurang dari total");
    order.pos = { ...order.pos!, gross: priced.itemsGross, discount: priced.discountTotal, cashReceived: payment === "cash" ? input.cashReceived : order.total, change: payment === "cash" ? input.cashReceived - order.total : 0 };
    db.orders.push(order);
    return { id: order.id, changed: setStatus(db, order, "completed") };
  });
  if (changed.length) await syncStock(changed);
  return id;
}
