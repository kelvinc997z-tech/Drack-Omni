import { describe, expect, it } from "vitest";
import { buildPnl, pnlCsv } from "@/lib/finance/pnl";
import { demoFees, DEMO_FEE_RATES, feeTotal, filterPayoutRows, payoutRows, payoutSummary, recordActual, resolveMismatch, statusFor, syncPayouts } from "@/lib/finance/settlement";
import { monthlyExpenseTotals, validateExpense } from "@/lib/finance/expenses";
import { buildSeed } from "@/lib/seed";
import type { DB, Order } from "@/lib/types";

const NOW = new Date("2026-11-18T05:00:00Z");

function order(id: string, o: Partial<Order> = {}): Order {
  return {
    id,
    storeId: "st_a",
    externalOrderId: `EXT-${id}`,
    createdAt: "2026-11-01T03:00:00Z",
    buyerName: "B",
    buyerCity: "Jakarta",
    items: [{ listingId: "", sku: "SKU-A", name: "A", qty: 2, price: 50000 }],
    subtotal: 100000,
    shippingFee: 10000,
    platformFee: 8000,
    total: 110000,
    status: "completed",
    courier: "JNE",
    trackingNo: "T",
    warehouseId: "wh",
    stockReserved: false,
    stockDeducted: true,
    ...o,
  };
}

function miniDb(orders: Order[], extra: Partial<DB> = {}): DB {
  return {
    version: 1,
    stores: [
      { id: "st_a", channel: "shopee", name: "Toko A", externalShopId: "1", status: "connected", autoSync: true, lastSyncAt: null },
      { id: "st_b", channel: "tiktok", name: "Toko B", externalShopId: "2", status: "connected", autoSync: true, lastSyncAt: null },
    ],
    products: [{ sku: "SKU-A", name: "A", category: "x", cost: 30000, price: 50000, weightGram: 100, emoji: "", createdAt: "2026-01-01" }],
    warehouses: [{ id: "wh", name: "W", city: "Jakarta" }],
    stock: [],
    listings: [],
    orders,
    movements: [],
    syncLogs: [],
    settings: { stockPushPercent: 100, lowStockThreshold: 5, defaultWarehouseId: "wh" },
    ...extra,
  };
}

describe("settlement math", () => {
  it("fee breakdown follows the channel rates and expected = subtotal - fees", () => {
    const o = order("o1");
    const f = demoFees(o, "shopee");
    const r = DEMO_FEE_RATES.shopee;
    expect(f.commission).toBe(Math.round(100000 * r.commission));
    expect(f.service).toBe(Math.round(100000 * r.service));
    expect(f.transaction).toBe(Math.round(100000 * r.transaction));
    expect(f.tax).toBe(500);
    expect(f.shippingSubsidy).toBeLessThanOrEqual(5000);
    expect(f.sellerVoucher).toBeLessThanOrEqual(15000);
    expect(demoFees(o, "shopee")).toEqual(f); // deterministic per order
    const db = miniDb([o]);
    syncPayouts(db, NOW);
    const p = db.payouts![0];
    expect(p.expected).toBe(100000 - feeTotal(p.fees));
    expect(p.expected).toBe(p.gross - Object.values(p.fees).reduce((a, b) => a + b, 0));
  });

  it("creates records only for shipped/completed marketplace orders and pays completed ones after the delay", () => {
    const db = miniDb([
      order("done"),
      order("shipped", { status: "shipped" }),
      order("fresh", { createdAt: new Date(NOW.getTime() - 3600_000).toISOString() }),
      order("open", { status: "to_process", stockDeducted: false }),
      order("cancel", { status: "cancelled" }),
      order("manual", { source: "manual", storeId: "manual" }),
    ]);
    const r = syncPayouts(db, NOW);
    expect(r.created).toBe(3);
    const by = (id: string) => db.payouts!.find((p) => p.orderId === id);
    expect(by("open") ?? by("cancel") ?? by("manual")).toBeUndefined();
    expect(by("shipped")).toMatchObject({ status: "pending", actual: null });
    expect(by("fresh")).toMatchObject({ status: "pending", actual: null });
    expect(by("done")!.actual).not.toBeNull();
    expect(syncPayouts(db, NOW)).toEqual({ created: 0, paid: 0, removed: 0 }); // idempotent
  });

  it("removes unpaid records of orders cancelled later, keeps paid ones", () => {
    const db = miniDb([order("a", { status: "shipped" })]);
    syncPayouts(db, NOW);
    db.orders[0].status = "cancelled";
    expect(syncPayouts(db, NOW).removed).toBe(1);
    expect(db.payouts).toHaveLength(0);
  });

  it("detects mismatches and resolves them only with a note", () => {
    expect(statusFor(1000, null)).toBe("pending");
    expect(statusFor(1000, 1000)).toBe("settled");
    expect(statusFor(1000, 990)).toBe("mismatch");
    expect(statusFor(1000, 1010)).toBe("mismatch");
    expect(statusFor(1000, 990, true)).toBe("settled");

    const db = miniDb([order("a", { status: "shipped" })]);
    syncPayouts(db, NOW);
    const p = db.payouts![0];
    expect(() => resolveMismatch(p, "x")).toThrow(/Selisih/);
    recordActual(p, p.expected - 2500, "");
    expect(p.status).toBe("mismatch");
    expect(payoutSummary([p])).toMatchObject({ mismatchCount: 1, mismatchAmount: 2500, received: p.expected - 2500, pending: 0 });
    expect(() => resolveMismatch(p, "  ")).toThrow(/catatan/);
    resolveMismatch(p, "Klaim ongkir ditolak");
    expect(p).toMatchObject({ status: "settled", resolved: true, note: "Klaim ongkir ditolak" });
    expect(payoutSummary([p]).mismatchCount).toBe(0);
    expect(() => recordActual(p, -1, "")).toThrow(/tidak valid/);
    recordActual(p, p.expected, "");
    expect(p).toMatchObject({ status: "settled", resolved: false });
  });

  it("seed has payouts with some mismatches, and the filter puts mismatches first", () => {
    const db = buildSeed(NOW);
    const rows = payoutRows(db);
    expect(rows.length).toBeGreaterThan(50);
    const sum = payoutSummary(rows);
    expect(sum.mismatchCount).toBeGreaterThan(0);
    expect(sum.mismatchCount).toBeLessThan(rows.length / 4);
    for (const p of rows) expect(p.expected).toBe(p.gross - feeTotal(p.fees));
    expect(rows.every((p) => !db.orders.find((o) => o.id === p.orderId)!.pos)).toBe(true);
    const sorted = filterPayoutRows(rows, {});
    expect(sorted[0].status).toBe("mismatch");
    expect(filterPayoutRows(rows, { status: "pending" }).every((p) => p.actual === null)).toBe(true);
  });
});

describe("expenses", () => {
  it("validates input and totals per month", () => {
    const db = miniDb([]);
    expect(() => validateExpense(db, { date: "2026-13-40", category: "sewa", amount: 1, note: "", storeId: null })).toThrow(/Tanggal/);
    expect(() => validateExpense(db, { date: "2026-11-01", category: "pajak", amount: 1, note: "", storeId: null })).toThrow(/Kategori/);
    expect(() => validateExpense(db, { date: "2026-11-01", category: "sewa", amount: 0, note: "", storeId: null })).toThrow(/Nominal/);
    expect(() => validateExpense(db, { date: "2026-11-01", category: "sewa", amount: 10, note: "", storeId: "nope" })).toThrow(/Toko/);
    const base = { note: "", storeId: null, createdAt: "", createdBy: "" };
    const totals = monthlyExpenseTotals([
      { id: "1", date: "2026-10-03", category: "sewa", amount: 100, ...base },
      { id: "2", date: "2026-11-03", category: "sewa", amount: 200, ...base },
      { id: "3", date: "2026-11-09", category: "iklan", amount: 50, ...base },
    ]);
    expect(totals).toEqual([
      { month: "2026-11", total: 250, byCategory: { sewa: 200, iklan: 50 } },
      { month: "2026-10", total: 100, byCategory: { sewa: 100 } },
    ]);
  });
});

describe("profit & loss", () => {
  const from = new Date("2026-10-01T00:00:00+07:00");
  const to = new Date("2026-11-30T23:59:59.999+07:00");

  it("net = revenue - cogs - fees - payout shortfall - refunds - expenses, per store and per month", () => {
    const db = miniDb(
      [
        order("a1"), // Toko A, Nov: rev 100k, cogs 60k
        order("a2", { createdAt: "2026-10-10T03:00:00Z", platformFee: 7000 }), // Oct, no payout -> platformFee
        order("b1", { storeId: "st_b", subtotal: 50000, items: [{ listingId: "", sku: "SKU-A", name: "A", qty: 1, price: 50000 }] }),
        order("x", { status: "cancelled" }),
        order("u", { status: "unpaid", stockDeducted: false }),
        order("old", { createdAt: "2026-08-01T00:00:00Z" }),
        order("pos1", { source: "manual", storeId: "manual", subtotal: 45000, platformFee: 0, items: [{ listingId: "", sku: "SKU-A", name: "A", qty: 1, price: 50000 }], pos: { receiptNo: "POS-1", cashier: "k", payment: "cash", gross: 50000, discount: 5000, cashReceived: 50000, change: 5000 } }),
        order("m1", { source: "manual", storeId: "manual", subtotal: 50000, platformFee: 0, items: [{ listingId: "", sku: "SKU-A", name: "A", qty: 1, price: 50000 }] }),
      ],
      {
        payouts: [
          { id: "p1", orderId: "a1", storeId: "st_a", gross: 100000, fees: { commission: 6000, service: 2000, shippingSubsidy: 0, sellerVoucher: 1000, transaction: 1000, tax: 500 }, expected: 89500, actual: 87000, status: "mismatch", createdAt: "", settledAt: "", note: "" },
        ],
        expenses: [
          { id: "e1", date: "2026-11-05", category: "iklan", amount: 4000, note: "", storeId: "st_a", createdAt: "", createdBy: "" },
          { id: "e2", date: "2026-11-06", category: "sewa", amount: 20000, note: "", storeId: null, createdAt: "", createdBy: "" },
          { id: "e3", date: "2026-07-06", category: "sewa", amount: 99999, note: "", storeId: null, createdAt: "", createdBy: "" },
        ],
        returns: [
          { id: "r1", number: "RT-1", orderId: "a1", createdAt: "2026-11-03T00:00:00Z", closedAt: "2026-11-04T00:00:00Z", status: "completed", reason: "", note: "", warehouseId: "wh", refundAmount: 50000, items: [{ line: 0, sku: "SKU-A", name: "A", qty: 1, price: 50000, condition: "sellable" }] },
          { id: "r2", number: "RT-2", orderId: "a1", createdAt: "2026-11-03T00:00:00Z", status: "requested", reason: "", note: "", warehouseId: "wh", refundAmount: 50000, items: [] },
        ],
      },
    );
    const p = buildPnl(db, from, to);
    const unit = (id: string) => p.perUnit.find((u) => u.id === id)!;

    // Toko A: a1 (payout fees 10.5k, shortfall 2.5k) + a2 (platformFee 7k); refund 50k restocks 1 unit (cost 30k).
    expect(unit("st_a")).toMatchObject({ revenue: 200000, cogs: 120000 - 30000, fees: 10500 + 7000, payoutDiff: 2500, refunds: 50000, expenses: 4000, orders: 2 });
    expect(unit("st_a").grossProfit).toBe(200000 - 90000 - 17500);
    expect(unit("st_a").net).toBe(200000 - 90000 - 17500 - 2500 - 50000 - 4000);
    expect(unit("st_b")).toMatchObject({ revenue: 50000, cogs: 30000, fees: 8000, net: 12000 });
    expect(unit("pos")).toMatchObject({ name: "Kasir (POS)", revenue: 45000, cogs: 30000, fees: 0, net: 15000 });
    expect(unit("manual")).toMatchObject({ revenue: 50000, net: 20000 });
    expect(unit("general")).toMatchObject({ expenses: 20000, net: -20000 });

    const sum = (k: "revenue" | "net" | "expenses") => p.perUnit.reduce((a, u) => a + u[k], 0);
    expect(p.total.revenue).toBe(sum("revenue"));
    expect(p.total.net).toBe(sum("net"));
    expect(p.total.expenses).toBe(24000);
    expect(p.total.net).toBe(p.total.revenue - p.total.cogs - p.total.fees - p.total.payoutDiff - p.total.refunds - p.total.expenses);

    expect(p.monthly.map((m) => m.month)).toEqual(["2026-10", "2026-11"]);
    expect(p.monthly[0]).toMatchObject({ revenue: 100000, cogs: 60000, fees: 7000, net: 33000 });
    expect(p.monthly[0].net + p.monthly[1].net).toBe(p.total.net);

    const csv = pnlCsv(p, "2026-10-01", "2026-11-30");
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain(`TOTAL,${p.total.revenue},${p.total.cogs}`);
    expect(csv).toContain("Kasir (POS)");
  });

  it("works on a db without finance collections (older db.json)", () => {
    const p = buildPnl(miniDb([order("a")]), from, to);
    expect(p.total).toMatchObject({ revenue: 100000, fees: 8000, expenses: 0, refunds: 0, payoutDiff: 0, net: 32000 });
  });

  it("seeded demo P&L adds up", () => {
    const db = buildSeed(NOW);
    const p = buildPnl(db, new Date(NOW.getTime() - 40 * 86400000), NOW);
    expect(p.total.revenue).toBeGreaterThan(0);
    expect(p.total.expenses).toBeGreaterThan(0);
    expect(p.perUnit.some((u) => u.kind === "pos" && u.revenue > 0)).toBe(true);
    expect(p.total.net).toBe(p.total.revenue - p.total.cogs - p.total.fees - p.total.payoutDiff - p.total.refunds - p.total.expenses);
  });
});
