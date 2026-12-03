import type { ReactNode } from "react";
import { number, rupiah } from "@/lib/format";
import type { TaxBreakdown } from "@/lib/sales/types";

/**
 * A4 sales document (quote, invoice, service receipt), black on white in every theme, the same pattern as
 * the PO print. "Unduh PDF" is the browser's print dialog with "Save as PDF".
 */
export function SalesDocument({
  kind,
  number: docNo,
  status,
  seller,
  sellerNpwp,
  party,
  meta,
  lines,
  totals,
  notes,
}: {
  kind: string;
  number: string;
  status?: string;
  seller: string;
  sellerNpwp?: string;
  party: { label: string; name: string; lines: string[] };
  meta: [string, string][];
  lines: { name: string; sku: string; qty: number; price: number }[];
  totals: { gross: number; discounts: { label: string; amount: number }[]; tax?: Pick<TaxBreakdown, "rate" | "inclusive" | "dpp" | "ppn">; shipping: number; total: number; paid?: number };
  notes?: ReactNode;
}) {
  const row = "flex justify-between gap-6 py-0.5";
  return (
    <article className="mx-auto max-w-3xl rounded-md border border-border bg-white p-6 text-sm text-black shadow-sm md:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
      <style>{"@media print { @page { size: A4; margin: 14mm; } }"}</style>
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-black/30 pb-4">
        <div className="min-w-0">
          <p className="text-xl font-semibold">{seller}</p>
          {sellerNpwp && <p className="text-xs">NPWP {sellerNpwp}</p>}
        </div>
        <div className="text-right">
          <p className="text-2xl font-light tracking-tight uppercase">{kind}</p>
          <p className="font-mono text-sm">{docNo}</p>
          {status && <p className="mt-1 text-xs font-semibold uppercase">{status}</p>}
        </div>
      </header>
      <section className="grid gap-4 py-4 sm:grid-cols-3 print:grid-cols-3">
        <div className="min-w-0 sm:col-span-2 print:col-span-2">
          <p className="text-xs text-black/70">{party.label}</p>
          <p className="font-semibold">{party.name}</p>
          {party.lines.filter(Boolean).map((l, i) => <p key={i}>{l}</p>)}
        </div>
        <div>
          {meta.map(([k, v]) => (
            <div key={k} className="mb-1">
              <p className="text-xs text-black/70">{k}</p>
              <p>{v}</p>
            </div>
          ))}
        </div>
      </section>
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-y border-black text-left text-xs text-black/70">
            <th className="py-2 pr-2 font-medium">No.</th>
            <th className="py-2 font-medium">Barang / jasa</th>
            <th className="py-2 text-right font-medium">Qty</th>
            <th className="py-2 text-right font-medium">Harga</th>
            <th className="py-2 text-right font-medium">Jumlah</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i} className="border-b border-black/15 align-top">
              <td className="py-2 pr-2">{i + 1}</td>
              <td className="py-2">{l.name}{l.sku && <span className="block font-mono text-xs text-black/70">{l.sku}</span>}</td>
              <td className="py-2 text-right tabular-nums">{number(l.qty)}</td>
              <td className="py-2 text-right tabular-nums">{number(l.price)}</td>
              <td className="py-2 text-right tabular-nums">{number(l.qty * l.price)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 ml-auto w-full max-w-xs tabular-nums">
        <div className={row}><span>Subtotal</span><span>{rupiah(totals.gross)}</span></div>
        {totals.discounts.filter((d) => d.amount > 0).map((d, i) => <div key={i} className={row}><span>{d.label}</span><span>−{rupiah(d.amount)}</span></div>)}
        {totals.tax && (
          <>
            <div className={row}><span>DPP</span><span>{rupiah(totals.tax.dpp)}</span></div>
            <div className={row}><span>PPN {totals.tax.rate}%{totals.tax.inclusive ? " (termasuk)" : ""}</span><span>{rupiah(totals.tax.ppn)}</span></div>
          </>
        )}
        {totals.shipping > 0 && <div className={row}><span>Ongkir</span><span>{rupiah(totals.shipping)}</span></div>}
        <div className={`${row} mt-1 border-t border-black pt-1 text-base font-semibold`}><span>Total</span><span>{rupiah(totals.total)}</span></div>
        {totals.paid !== undefined && (
          <>
            <div className={row}><span>Sudah dibayar</span><span>{rupiah(totals.paid)}</span></div>
            <div className={`${row} font-semibold`}><span>Sisa tagihan</span><span>{rupiah(totals.total - totals.paid)}</span></div>
          </>
        )}
      </div>
      {notes && <div className="mt-6 border-t border-black/30 pt-3 text-xs text-black/80">{notes}</div>}
    </article>
  );
}
