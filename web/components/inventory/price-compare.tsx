import Link from "next/link";
import { dateOnly, number, rupiah } from "@/lib/format";
import { PRICE_SOURCE_LABEL, type Offer } from "@/lib/inventory/supplier-prices";

/** Suppliers' prices for one SKU, cheapest first. The cheapest row carries a "Termurah" tag (text, not colour alone). */
export function PriceCompareTable({ offers, hpp }: { offers: Offer[]; hpp?: number }) {
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead>
          <tr><th>Pemasok</th><th className="num">Harga / unit</th><th className="num">Min. order</th><th>Sumber</th><th>Diperbarui</th></tr>
        </thead>
        <tbody>
          {offers.map((o) => (
            <tr key={o.supplierId} className={o.cheapest ? "bg-success-soft/50" : undefined}>
              <td className="min-w-44">
                <Link href={`/purchasing/suppliers/${o.supplierId}`} className="font-medium text-primary hover:underline">{o.name}</Link>
                <span className="ml-2 inline-flex flex-wrap gap-1 align-middle">
                  {o.cheapest && <span className="tag bg-success-soft text-success">Termurah</span>}
                  {o.preferred && <span className="tag bg-primary-soft text-primary">Utama</span>}
                </span>
              </td>
              <td className={`num ${o.cheapest ? "font-semibold text-success" : ""}`}>
                {rupiah(o.unitCost)}
                {hpp !== undefined && hpp > 0 && o.unitCost !== hpp && <div className="text-xs font-normal text-muted">{o.unitCost < hpp ? "di bawah" : "di atas"} HPP {rupiah(hpp)}</div>}
              </td>
              <td className="num">{o.minQty ? number(o.minQty) : "-"}</td>
              <td className="text-xs text-muted">{PRICE_SOURCE_LABEL[o.source]}</td>
              <td className="text-xs whitespace-nowrap text-muted">{dateOnly(o.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
