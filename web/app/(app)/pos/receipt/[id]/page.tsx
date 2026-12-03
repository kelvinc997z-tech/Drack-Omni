import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { sellerName } from "@/lib/fulfilment/common";
import { rupiah } from "@/lib/format";
import { PAYMENT_METHOD_LABEL } from "@/lib/pos/sale";
import { PrintButton } from "../../../orders/print/print-button";

export const metadata = { title: "Struk | Drack Omni" };

const WIDTHS = { "58": "58mm", "80": "80mm" } as const;

export default async function ReceiptPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ w?: string }> }) {
  await requireAccess("pos.use");
  const { id } = await params;
  const { w } = await searchParams;
  const width = w === "58" ? "58" : "80";
  const db = await getDB();
  const o = db.orders.find((x) => x.id === id && x.pos);
  if (!o?.pos) notFound();
  const wh = db.warehouses.find((x) => x.id === o.warehouseId);
  const at = new Date(o.createdAt).toLocaleString("id-ID", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
  const row = "flex justify-between gap-2";

  return (
    <div>
      {/* Narrow thermal paper: the page box is the paper width, without browser margins. */}
      <style>{`@media print { @page { size: ${WIDTHS[width]} auto; margin: 0; } }`}</style>
      <div className="no-print">
        <PageHeader
          title="Struk penjualan"
          subtitle="Pilih lebar kertas printer thermal, lalu cetak."
          back={{ href: "/pos", label: "Kembali ke kasir" }}
          actions={
            <>
              <ul className="seg" aria-label="Lebar kertas">
                {(["58", "80"] as const).map((k) => (
                  <li key={k}>
                    <Link href={`/pos/receipt/${o.id}?w=${k}`} aria-current={width === k ? "page" : undefined} className="seg-item">{k} mm</Link>
                  </li>
                ))}
              </ul>
              <PrintButton />
            </>
          }
        />
      </div>
      <article
        style={{ width: WIDTHS[width] }}
        className={`mx-auto bg-white p-3 font-mono text-black shadow-sm ring-1 ring-border print:p-[3mm] print:shadow-none print:ring-0 ${width === "58" ? "text-[11px] leading-[1.35]" : "text-[11.5px] leading-[1.4]"}`}
      >
        <header className="text-center">
          <p className="text-[1.25em] font-bold">{sellerName(db, o)}</p>
          {wh && <p>{wh.name}, {wh.city}</p>}
        </header>
        <div className="my-2 border-t border-dashed border-black" />
        <div className={row}><span>No</span><span>{o.pos.receiptNo}</span></div>
        <div className={row}><span>Waktu</span><span>{at}</span></div>
        <div className={row}><span>Kasir</span><span className="truncate">{o.pos.cashier}</span></div>
        {o.buyerName !== "Pelanggan umum" && <div className={row}><span>Pelanggan</span><span className="truncate">{o.buyerName}</span></div>}
        <div className="my-2 border-t border-dashed border-black" />
        <ul className="space-y-1">
          {o.items.map((i, k) => (
            <li key={k}>
              <p>{i.name}</p>
              <div className={row}>
                <span>{i.qty} x {rupiah(i.price)}</span>
                <span>{rupiah(i.qty * i.price)}</span>
              </div>
            </li>
          ))}
        </ul>
        <div className="my-2 border-t border-dashed border-black" />
        <div className={row}><span>Subtotal</span><span>{rupiah(o.pos.gross)}</span></div>
        {o.sales
          ? o.sales.discounts.filter((d) => d.amount > 0).map((d, k) => <div key={k} className={row}><span className="truncate">{d.label}</span><span>-{rupiah(d.amount)}</span></div>)
          : o.pos.discount > 0 && <div className={row}><span>Diskon</span><span>-{rupiah(o.pos.discount)}</span></div>}
        {o.sales?.tax && (
          <>
            <div className={row}><span>DPP</span><span>{rupiah(o.sales.tax.dpp)}</span></div>
            <div className={row}><span>PPN {o.sales.tax.rate}%{o.sales.tax.inclusive ? " (termasuk)" : ""}</span><span>{rupiah(o.sales.tax.ppn)}</span></div>
          </>
        )}
        <div className={`${row} text-[1.15em] font-bold`}><span>TOTAL</span><span>{rupiah(o.total)}</span></div>
        <div className={row}><span>{PAYMENT_METHOD_LABEL[o.pos.payment]}</span><span>{rupiah(o.pos.cashReceived)}</span></div>
        {o.pos.payment === "cash" && <div className={row}><span>Kembali</span><span>{rupiah(o.pos.change)}</span></div>}
        {o.sales?.pointsEarned ? <div className={row}><span>Poin didapat</span><span>+{o.sales.pointsEarned}</span></div> : null}
        <div className="my-2 border-t border-dashed border-black" />
        <p className="text-center">Terima kasih sudah berbelanja.</p>
      </article>
    </div>
  );
}
