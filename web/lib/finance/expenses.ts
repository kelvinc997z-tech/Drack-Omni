import type { DB, Expense, ExpenseCategory } from "../types";

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  gaji: "Gaji & upah",
  sewa: "Sewa tempat",
  iklan: "Iklan & promosi",
  packaging: "Packaging",
  logistik: "Ongkir & logistik",
  utilitas: "Listrik, air & internet",
  lainnya: "Lainnya",
};
export const EXPENSE_CATEGORIES = Object.keys(EXPENSE_CATEGORY_LABEL) as ExpenseCategory[];

export function validateExpense(db: DB, input: { date: string; category: string; amount: number; note: string; storeId: string | null }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(new Date(`${input.date}T00:00:00Z`).getTime())) throw new Error("Tanggal tidak valid");
  if (!(EXPENSE_CATEGORIES as string[]).includes(input.category)) throw new Error("Kategori tidak valid");
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new Error("Nominal harus lebih dari 0");
  if (input.amount > 10_000_000_000) throw new Error("Nominal terlalu besar");
  if (input.note.length > 200) throw new Error("Catatan maksimal 200 karakter");
  if (input.storeId && !db.stores.some((s) => s.id === input.storeId)) throw new Error("Toko tidak ditemukan");
  return { ...input, category: input.category as ExpenseCategory };
}

/** Totals per month (YYYY-MM), newest first, with a per-category split. */
export function monthlyExpenseTotals(expenses: Expense[]) {
  const m = new Map<string, { month: string; total: number; byCategory: Partial<Record<ExpenseCategory, number>> }>();
  for (const e of expenses) {
    const k = e.date.slice(0, 7);
    const cur = m.get(k) ?? { month: k, total: 0, byCategory: {} };
    cur.total += e.amount;
    cur.byCategory[e.category] = (cur.byCategory[e.category] ?? 0) + e.amount;
    m.set(k, cur);
  }
  return [...m.values()].sort((a, b) => b.month.localeCompare(a.month));
}

/** Demo expenses for the seed: one month of recurring costs plus ad spend per store, matching the 30 days of demo orders. */
export function demoExpenses(now: Date, storeIds: string[]): Expense[] {
  const out: Expense[] = [];
  const day = (offset: number) => new Date(now.getTime() - offset * 86400000).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const created = new Date(now.getTime() - 60 * 86400000).toISOString();
  let n = 0;
  const push = (offset: number, category: ExpenseCategory, amount: number, note: string, storeId: string | null = null) =>
    out.push({ id: `ex_${++n}`, date: day(offset), category, amount, note, storeId, createdAt: created, createdBy: "Akun Demo" });
  push(25, "sewa", 3_500_000, "Sewa gudang Jakarta");
  push(24, "gaji", 9_600_000, "Gaji 3 staf gudang & admin");
  push(20, "utilitas", 850_000, "Listrik dan internet gudang");
  push(12, "packaging", 1_250_000, "Kardus, bubble wrap, lakban");
  storeIds.forEach((id, i) => push(8 + i, "iklan", 750_000 + i * 250_000, "Iklan marketplace", id));
  push(3, "logistik", 420_000, "Kurir instan untuk pesanan grosir");
  return out;
}
