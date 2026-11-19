import { isManual, ORDER_CHANNEL_LABEL, orderChannel, PAYMENT_LABEL, SALES_CHANNEL_LABEL, sellerName } from "@/lib/fulfilment/common";
import { dateOnly, rupiah } from "@/lib/format";
import type { DB, Order } from "@/lib/types";

function payment(db: DB, o: Order) {
  if (isManual(o)) return PAYMENT_LABEL[o.paymentStatus ?? "unpaid"];
  if (o.status === "unpaid") return "Menunggu pembayaran";
  if (o.status === "cancelled") return "Dibatalkan";
  const ch = orderChannel(db, o);
  return `Lunas via ${ch ? ORDER_CHANNEL_LABEL[ch] : "marketplace"}`;
}

/** Printable invoices, one per page. Always black on white so it prints the same in dark mode. */
export function Invoices({ db, orders, size = "a4" }: { db: DB; orders: Order[]; size?: "a4" | "a5" }) {
  return (
    <div className="space-y-6 print:space-y-0">
      {orders.map((o) => {
        const ch = orderChannel(db, o);
        const wh = db.warehouses.find((w) => w.id === o.warehouseId);
        const paid = payment(db, o);
        return (
          <article
            key={o.id}
            className={`mx-auto not-last:break-after-page rounded-md border border-border bg-white text-black shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none ${
              size === "a5" ? "max-w-[148mm] p-5 text-[12px] print:text-[10.5px]" : "max-w-3xl p-6 text-sm md:p-8"
            }`}
          >
            <header className="flex flex-wrap items-start justify-between gap-4 border-b border-black/20 pb-4">
              <div>
                <p className="text-xl font-semibold">{sellerName(db, o)}</p>
                <p className="text-black/60">{wh ? `${wh.name}, ${wh.city}` : ""}</p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-light tracking-tight">INVOICE</p>
                <p className="font-mono text-xs">INV/{o.createdAt.slice(0, 10).replace(/-/g, "")}/{o.externalOrderId.replace(/[^A-Za-z0-9-]/g, "")}</p>
              </div>
            </header>
            <section className="grid gap-4 py-4 sm:grid-cols-3 print:grid-cols-3">
              <div>
                <p className="text-xs text-black/60">Ditagihkan kepada</p>
                <p className="font-semibold">{o.buyerName}</p>
                {o.buyerPhone && <p>{o.buyerPhone}</p>}
                <p>{o.buyerAddress ? `${o.buyerAddress}, ` : ""}{o.buyerCity}</p>
              </div>
              <div>
                <p className="text-xs text-black/60">No. pesanan</p>
                <p className="font-mono">{o.externalOrderId}</p>
                <p className="mt-1 text-xs text-black/60">Tanggal</p>
                <p>{dateOnly(o.createdAt)}</p>
              </div>
              <div>
                <p className="text-xs text-black/60">Channel</p>
                <p>{ch ? ORDER_CHANNEL_LABEL[ch] : "-"}{isManual(o) && o.salesChannel ? ` (${SALES_CHANNEL_LABEL[o.salesChannel]})` : ""}</p>
                <p className="mt-1 text-xs text-black/60">Pengiriman</p>
                <p>{o.courier}{o.trackingNo ? <span className="block font-mono text-xs">{o.trackingNo}</span> : null}</p>
              </div>
            </section>
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-y border-black/30 text-left text-xs text-black/60">
                  <th className="py-2 font-medium">Produk</th>
                  <th className="py-2 text-right font-medium">Qty</th>
                  <th className="py-2 text-right font-medium">Harga</th>
                  <th className="py-2 text-right font-medium">Jumlah</th>
                </tr>
              </thead>
              <tbody>
                {o.items.map((i, k) => (
                  <tr key={k} className="break-inside-avoid border-b border-black/10">
                    <td className="py-2 pr-3">{i.name}{i.sku && <span className="block font-mono text-xs text-black/60">{i.sku}</span>}</td>
                    <td className="py-2 text-right tabular-nums">{i.qty}</td>
                    <td className="py-2 text-right tabular-nums whitespace-nowrap">{rupiah(i.price)}</td>
                    <td className="py-2 text-right tabular-nums whitespace-nowrap">{rupiah(i.qty * i.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs text-black/60">Pembayaran</p>
                <p className="font-semibold">{paid}</p>
              </div>
              <dl className="w-full max-w-xs space-y-1 tabular-nums">
                <div className="flex justify-between"><dt className="text-black/60">Subtotal</dt><dd>{rupiah(o.subtotal)}</dd></div>
                <div className="flex justify-between"><dt className="text-black/60">Ongkos kirim</dt><dd>{rupiah(o.shippingFee)}</dd></div>
                <div className="flex justify-between border-t border-black/30 pt-1.5 text-base font-semibold"><dt>Total</dt><dd>{rupiah(o.total)}</dd></div>
              </dl>
            </div>
            <p className="mt-8 text-center text-xs text-black/50">Terima kasih sudah berbelanja di {sellerName(db, o)}.</p>
          </article>
        );
      })}
    </div>
  );
}
