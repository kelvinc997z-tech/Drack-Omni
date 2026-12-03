import { ReceiptText } from "lucide-react";
import Link from "next/link";
import { createInvoiceAction } from "@/app/sales-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { SalesFlow } from "@/components/sales/flow";
import { TotalsList } from "@/components/sales/bits";
import { Card, Empty, PageHeader, ProductCell } from "@/components/ui";
import { countsAsSale } from "@/lib/analytics";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { dateOnly, number } from "@/lib/format";
import { isManual } from "@/lib/fulfilment/common";
import { orderDiscountTotal } from "@/lib/sales/checkout";
import { termsOfCustomer } from "@/lib/sales/customers";
import { activeInvoices, invoiceableLines } from "@/lib/sales/invoices";

export const metadata = { title: "Buat faktur | Drack Omni" };

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  await requireAccess("invoices.manage");
  const sp = await searchParams;
  const db = await getDB();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const candidates = db.orders
    .filter((o) => isManual(o) && !o.pos && countsAsSale(o) && invoiceableLines(db, o).some((l) => l.remaining > 0) && (o.paymentStatus !== "paid" || activeInvoices(db, o.id).length > 0))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const o = sp.order ? db.orders.find((x) => x.id === sp.order) : undefined;

  if (!o) {
    return (
      <>
        <PageHeader title="Buat faktur" subtitle="Pilih pesanan yang akan ditagih." back={{ href: "/sales/invoices", label: "Semua faktur" }} />
        <div className="card">
          {candidates.length === 0 ? (
            <Empty icon={<ReceiptText aria-hidden />} title="Tidak ada pesanan yang perlu ditagih">Pesanan dari penawaran, pesanan manual tempo dan servis muncul di sini sampai semua barangnya ditagih.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-hover">
                <thead><tr><th>Pesanan</th><th>Pembeli</th><th>Tanggal</th><th className="num">Total (Rp)</th><th><span className="sr-only">Aksi</span></th></tr></thead>
                <tbody>
                  {candidates.map((x) => (
                    <tr key={x.id}>
                      <td className="code">{x.externalOrderId}</td>
                      <td>{x.buyerName}</td>
                      <td className="text-xs text-muted">{dateOnly(x.createdAt)}</td>
                      <td className="num">{number(x.total)}</td>
                      <td><Link href={`/sales/invoices/new?order=${x.id}`} className="btn btn-sm">Tagih</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </>
    );
  }

  const lines = invoiceableLines(db, o);
  const prev = activeInvoices(db, o.id);
  const shippingLeft = o.shippingFee - prev.reduce((a, i) => a + i.shippingFee, 0);
  const terms = termsOfCustomer(db, o.sales?.customerId);
  const gross = o.items.reduce((a, it) => a + it.price * it.qty, 0);
  const disc = orderDiscountTotal(o);

  return (
    <>
      <PageHeader title={`Faktur untuk ${o.externalOrderId}`} subtitle={`${o.buyerName} · tempo ${terms} hari`} back={{ href: `/orders/${o.id}`, label: "Kembali ke pesanan" }} />
      <SalesFlow current={2} className="mb-4" />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card title="Barang yang ditagih" description="Isi jumlah yang ditagih sekarang. Sisanya bisa ditagih di faktur berikutnya.">
          <ActionForm action={createInvoiceAction} inlineError>
            <input type="hidden" name="orderId" value={o.id} />
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Barang</th><th className="num">Dipesan</th><th className="num">Sudah ditagih</th><th className="num">Harga (Rp)</th><th className="num">Tagih sekarang</th></tr></thead>
                <tbody>
                  {lines.map((l) => (
                    <tr key={l.line}>
                      <td className="min-w-52"><ProductCell name={l.name} sku={l.sku ?? "Jasa"} thumb={false} /></td>
                      <td className="num">{number(l.qty)}</td>
                      <td className="num text-muted">{number(l.invoiced)}</td>
                      <td className="num">{number(l.price)}</td>
                      <td className="num">
                        <input type="hidden" name="line" value={l.line} />
                        <label htmlFor={`iq-${l.line}`} className="sr-only">Tagih {l.name}</label>
                        <input id={`iq-${l.line}`} name={`qty:${l.line}`} type="number" min={0} max={l.remaining} defaultValue={l.remaining} disabled={!l.remaining} className="input w-24 text-right tabular-nums" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-end gap-3 border-t border-border p-4 md:p-5">
              <div><label htmlFor="iv-date" className="label">Tanggal faktur</label><input id="iv-date" name="issueDate" type="date" defaultValue={today} className="input w-44" /></div>
              {shippingLeft > 0 && (
                <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-9"><input type="checkbox" name="includeShipping" value="1" defaultChecked={prev.length === 0} className="size-4 accent-primary" /> Tagih ongkir di faktur ini ({number(shippingLeft)})</label>
              )}
              <SubmitButton className="btn-primary ml-auto max-sm:w-full" icon={<ReceiptText aria-hidden className="size-4" />}>Buat faktur</SubmitButton>
            </div>
          </ActionForm>
        </Card>
        <Card title="Nilai pesanan">
          <div className="p-4 md:p-5">
            <TotalsList gross={gross} discounts={o.sales?.discounts ?? (disc ? [{ label: "Diskon", amount: disc }] : [])} tax={o.sales?.tax} shipping={o.shippingFee} total={o.total} />
            <p className="hint mt-3">Diskon dan PPN dibagi sesuai nilai barang. Faktur terakhir mengambil sisanya, jadi jumlah semua faktur sama dengan total pesanan.</p>
          </div>
        </Card>
      </div>
    </>
  );
}
