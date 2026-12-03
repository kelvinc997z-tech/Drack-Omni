import type { ReactNode } from "react";
import { rupiah } from "@/lib/format";
import type { OrderDiscount, TaxBreakdown } from "@/lib/sales/types";

/** Status/label tag: tinted, square, always text. `tone` is a pair of token classes. */
export function Tag({ tone, children }: { tone: string; children: ReactNode }) {
  return <span className={`tag ${tone}`}>{children}</span>;
}

/** Totals block shared by quotes, invoices and order documents: discounts, DPP/PPN, shipping, total. */
export function TotalsList({ gross, discounts, tax, shipping, total, className = "" }: { gross: number; discounts: Pick<OrderDiscount, "label" | "amount">[]; tax?: TaxBreakdown; shipping: number; total: number; className?: string }) {
  const row = "flex justify-between gap-4";
  return (
    <dl className={`space-y-1 text-sm ${className}`}>
      <div className={row}><dt className="text-muted">Subtotal barang</dt><dd className="tabular-nums">{rupiah(gross)}</dd></div>
      {discounts.filter((d) => d.amount > 0).map((d, i) => (
        <div key={i} className={row}><dt className="text-muted">{d.label}</dt><dd className="tabular-nums">−{rupiah(d.amount)}</dd></div>
      ))}
      {tax && (
        <>
          <div className={row}><dt className="text-muted">DPP</dt><dd className="tabular-nums">{rupiah(tax.dpp)}</dd></div>
          <div className={row}><dt className="text-muted">PPN {tax.rate}%{tax.inclusive ? " (termasuk)" : ""}</dt><dd className="tabular-nums">{rupiah(tax.ppn)}</dd></div>
        </>
      )}
      {shipping > 0 && <div className={row}><dt className="text-muted">Ongkir</dt><dd className="tabular-nums">{rupiah(shipping)}</dd></div>}
      <div className={`${row} border-t border-rule pt-2 text-base font-semibold`}><dt>Total</dt><dd className="tabular-nums">{rupiah(total)}</dd></div>
    </dl>
  );
}
