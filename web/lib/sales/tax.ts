// PPN math (pure). "Bantuan rekap": the app helps total DPP and PPN; it is not a tax filing and makes no
// legal claim. Indonesia's effective rate rules change (e.g. DPP nilai lain), so the rate is a setting.
import { countsAsSale } from "../analytics";
import { dayKey } from "../format";
import { toCsv } from "../finance/csv";
import { isManual } from "../fulfilment/common";
import type { DB } from "../types";
import { salesList, taxOf } from "./store";
import type { TaxBreakdown, TaxSettings } from "./types";

export const MAX_TAX_RATE = 50;

export function validateTaxSettings(input: { pkp: boolean; npwp: string; rate: number; inclusive: boolean }): TaxSettings {
  if (!Number.isFinite(input.rate) || input.rate < 0 || input.rate > MAX_TAX_RATE) throw new Error(`Tarif PPN harus 0 sampai ${MAX_TAX_RATE}%`);
  if (Math.round(input.rate * 100) !== input.rate * 100) throw new Error("Tarif PPN maksimal dua angka di belakang koma");
  const npwp = input.npwp.replace(/\D/g, "");
  if (npwp && npwp.length !== 15 && npwp.length !== 16) throw new Error("NPWP harus 15 atau 16 digit");
  if (input.pkp && !npwp) throw new Error("Isi NPWP untuk PKP");
  return { pkp: input.pkp, npwp, rate: input.rate, inclusive: input.inclusive };
}

/**
 * DPP and PPN of a rupiah amount, rounded to whole rupiah.
 * Inclusive: the amount already holds PPN, DPP = amount × 100 / (100 + rate), PPN = amount - DPP.
 * Exclusive: DPP = amount, PPN = DPP × rate / 100 (added on top).
 */
export function computeTax(amount: number, s: Pick<TaxSettings, "rate" | "inclusive">): TaxBreakdown {
  const base = Math.max(0, Math.round(amount));
  // Work in hundredths of a percent so 11 and 11.5 stay exact integers.
  const r = Math.round(s.rate * 100);
  if (s.inclusive) {
    const dpp = Math.round((base * 10000) / (10000 + r));
    return { rate: s.rate, inclusive: true, dpp, ppn: base - dpp };
  }
  return { rate: s.rate, inclusive: false, dpp: base, ppn: Math.round((base * r) / 10000) };
}

/** Tax for a sale under the tenant's settings, or undefined when the business is not PKP. */
export function taxFor(db: DB, amount: number): TaxBreakdown | undefined {
  const s = taxOf(db);
  return s.pkp ? computeTax(amount, s) : undefined;
}

/** What the buyer pays for goods: the amount itself (inclusive) or DPP + PPN (exclusive). */
export const goodsTotal = (amount: number, tax?: TaxBreakdown) => (tax ? tax.dpp + tax.ppn : amount);

export type TaxRow = { date: string; doc: string; party: string; npwp: string; dpp: number; ppn: number; rate: number; ref: string };

/**
 * PPN keluaran per period: every sale order carrying a tax breakdown (POS, manual, quote and repair
 * orders), by order date, the same date the P&L counts its revenue on. Cancelled and unpaid orders are
 * left out, like in the P&L. PPN masukan: receipts of POs whose prices include PPN, by receipt date.
 */
export function taxReport(db: DB, fromKey: string, toKey: string) {
  const customers = new Map(salesList(db, "customers").map((c) => [c.id, c]));
  const invoices = salesList(db, "invoices");
  const out: TaxRow[] = [];
  for (const o of db.orders) {
    const t = o.sales?.tax;
    if (!t || !isManual(o) || !countsAsSale(o)) continue;
    const d = dayKey(o.createdAt);
    if (d < fromKey || d > toKey) continue;
    const c = o.sales?.customerId ? customers.get(o.sales.customerId) : undefined;
    const inv = invoices.filter((i) => i.orderId === o.id && !i.voidedAt).map((i) => i.number);
    out.push({ date: d, doc: o.externalOrderId, party: c?.name ?? o.buyerName, npwp: c?.npwp ?? "", dpp: t.dpp, ppn: t.ppn, rate: t.rate, ref: inv.join(" ") });
  }
  const suppliers = new Map((db.suppliers ?? []).map((s) => [s.id, s]));
  const inRows: TaxRow[] = [];
  for (const po of db.purchaseOrders ?? []) {
    if (!po.ppnRate) continue;
    for (const r of po.receipts) {
      const d = dayKey(r.at);
      if (d < fromKey || d > toKey) continue;
      const value = r.lines.reduce((a, l) => a + l.qty * l.unitCost, 0);
      const t = computeTax(value, { rate: po.ppnRate, inclusive: true });
      const s = suppliers.get(po.supplierId);
      inRows.push({ date: d, doc: po.number, party: s?.name ?? "(pemasok dihapus)", npwp: s?.npwp ?? "", dpp: t.dpp, ppn: t.ppn, rate: po.ppnRate, ref: po.taxInvoiceNo ?? "" });
    }
  }
  const sort = (a: TaxRow, b: TaxRow) => a.date.localeCompare(b.date) || a.doc.localeCompare(b.doc);
  out.sort(sort);
  inRows.sort(sort);
  const sum = (rows: TaxRow[]) => rows.reduce((a, r) => ({ dpp: a.dpp + r.dpp, ppn: a.ppn + r.ppn }), { dpp: 0, ppn: 0 });
  const keluaran = sum(out), masukan = sum(inRows);
  return { output: out, input: inRows, keluaran, masukan, net: keluaran.ppn - masukan.ppn };
}

export type TaxReport = ReturnType<typeof taxReport>;

/** Flat CSV, one row per document, in the column order of a manual e-Faktur / Coretax entry. */
export function taxCsv(r: TaxReport, fromKey: string, toKey: string) {
  const head = ["jenis", "tanggal_dokumen", "nomor_dokumen", "nama_lawan_transaksi", "npwp_nik_lawan_transaksi", "tarif_ppn_persen", "dpp", "ppn", "referensi"];
  const row = (kind: string) => (x: TaxRow) => [kind, x.date, x.doc, x.party, x.npwp, x.rate, x.dpp, x.ppn, x.ref];
  return toCsv([
    [`Rekap PPN ${fromKey} sampai ${toKey} (bantuan rekap, bukan SPT)`],
    head,
    ...r.output.map(row("keluaran")),
    ...r.input.map(row("masukan")),
    [],
    ["total_keluaran", "", "", "", "", "", r.keluaran.dpp, r.keluaran.ppn, ""],
    ["total_masukan", "", "", "", "", "", r.masukan.dpp, r.masukan.ppn, ""],
    ["selisih_ppn", "", "", "", "", "", "", r.net, ""],
  ]);
}
