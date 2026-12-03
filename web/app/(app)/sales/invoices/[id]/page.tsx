import { Ban, Printer, Wallet } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { recordPaymentAction, voidInvoiceAction } from "@/app/sales-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { SalesFlow } from "@/components/sales/flow";
import { Tag, TotalsList } from "@/components/sales/bits";
import { Card, Empty, PageHeader, ProductCell, Stat, StatRow } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { dateOnly, number, rupiah } from "@/lib/format";
import { daysBetween, INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE, invoiceStatus, outstandingOf, paidOf, PAY_METHOD_LABEL, PAYMENT_KIND_LABEL } from "@/lib/sales/invoices";
import { salesList } from "@/lib/sales/store";

export const metadata = { title: "Faktur | Drack Omni" };
const d = (ymd: string) => dateOnly(`${ymd}T12:00:00+07:00`);

export default async function InvoiceDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { role } = await requireAccess("invoices.manage");
  const db = await getDB();
  const inv = salesList(db, "invoices").find((x) => x.id === id);
  if (!inv) notFound();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const st = invoiceStatus(inv, today);
  const out = outstandingOf(inv);
  const order = db.orders.find((o) => o.id === inv.orderId);
  const late = Math.max(0, daysBetween(inv.dueDate, today));
  const pay = can(role, "receivables.manage") && out > 0;

  return (
    <>
      <PageHeader
        title={<span className="font-mono">{inv.number}</span>}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <Tag tone={INVOICE_STATUS_TONE[st]}>{INVOICE_STATUS_LABEL[st]}</Tag>
            {inv.customerId ? <Link href={`/customers/${inv.customerId}`} className="text-primary hover:underline">{inv.customerName}</Link> : inv.customerName}
            {order && <>· Pesanan <Link href={`/orders/${order.id}`} className="code whitespace-nowrap text-primary hover:underline">{order.externalOrderId}</Link></>}
          </span>
        }
        back={{ href: "/sales/invoices", label: "Semua faktur" }}
        actions={<Link href={`/sales/invoices/${inv.id}/print`} className="btn"><Printer aria-hidden className="size-4" /> Cetak / Unduh PDF</Link>}
      />
      <SalesFlow current={3} complete={st === "paid"} className="mb-4" />
      <StatRow className="mb-4 md:mb-5">
        <Stat label="Total faktur" value={rupiah(inv.total)} />
        <Stat label="Sudah dibayar" value={rupiah(paidOf(inv))} tone={st === "paid" ? "good" : "default"} />
        <Stat label="Sisa tagihan" value={rupiah(out)} tone={st === "overdue" ? "danger" : out ? "warn" : "good"} />
        <Stat label="Jatuh tempo" value={d(inv.dueDate)} hint={st === "overdue" ? `Lewat ${late} hari` : `Terbit ${d(inv.issueDate)}`} tone={st === "overdue" ? "danger" : "default"} />
      </StatRow>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4">
          <Card title="Rincian">
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Barang / jasa</th><th className="num">Jumlah</th><th className="num">Harga (Rp)</th><th className="num">Subtotal (Rp)</th></tr></thead>
                <tbody>
                  {inv.lines.map((l, i) => (
                    <tr key={i}>
                      <td className="min-w-52"><ProductCell name={l.name} sku={l.sku || "Jasa"} thumb={false} /></td>
                      <td className="num">{number(l.qty)}</td>
                      <td className="num">{number(l.price)}</td>
                      <td className="num">{number(l.qty * l.price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-border p-4 md:p-5 sm:ml-auto sm:max-w-sm">
              <TotalsList gross={inv.gross} discounts={inv.discount ? [{ label: "Diskon", amount: inv.discount }] : []} tax={order?.sales?.tax ? { ...order.sales.tax, dpp: inv.dpp, ppn: inv.ppn } : undefined} shipping={inv.shippingFee} total={inv.total} />
            </div>
          </Card>
          <Card icon={<Wallet />} title="Pembayaran">
            {inv.payments.length === 0 ? (
              <Empty title="Belum ada pembayaran">{pay ? "Catat DP, cicilan atau pelunasan di formulir samping." : "Pembayaran dicatat oleh Owner/Admin."}</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Tanggal</th><th>Jenis</th><th>Metode</th><th>Referensi</th><th className="num">Jumlah (Rp)</th></tr></thead>
                  <tbody>
                    {inv.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="text-xs whitespace-nowrap">{d(p.date)}</td>
                        <td>{PAYMENT_KIND_LABEL[p.kind]}</td>
                        <td>{PAY_METHOD_LABEL[p.method]}</td>
                        <td className="text-xs text-muted">{[p.reference, p.note].filter(Boolean).join(" · ") || "-"}</td>
                        <td className="num">{number(p.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr><td colSpan={4}>Total dibayar</td><td className="num font-semibold">{number(paidOf(inv))}</td></tr></tfoot>
                </table>
              </div>
            )}
          </Card>
        </div>
        <aside className="min-w-0 space-y-4">
          {pay && (
            <Card icon={<Wallet />} title="Catat pembayaran">
              <ActionForm action={recordPaymentAction} inlineError className="grid grid-cols-2 gap-3 p-4 md:p-5">
                <input type="hidden" name="id" value={inv.id} />
                <div className="col-span-2"><label htmlFor="pay-amt" className="label">Jumlah (Rp)</label><input id="pay-amt" name="amount" inputMode="numeric" defaultValue={out} className="input w-full text-right tabular-nums" /></div>
                <div><label htmlFor="pay-date" className="label">Tanggal</label><input id="pay-date" name="date" type="date" defaultValue={today} className="input w-full" /></div>
                <div>
                  <label htmlFor="pay-kind" className="label">Jenis</label>
                  <select id="pay-kind" name="kind" defaultValue={inv.payments.length ? "installment" : "full"} className="input w-full">{Object.entries(PAYMENT_KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                </div>
                <div>
                  <label htmlFor="pay-method" className="label">Metode</label>
                  <select id="pay-method" name="method" className="input w-full">{Object.entries(PAY_METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                </div>
                <div><label htmlFor="pay-ref" className="label">Referensi</label><input id="pay-ref" name="reference" placeholder="No. transfer" className="input w-full" /></div>
                <div className="col-span-2"><label htmlFor="pay-note" className="label">Catatan</label><input id="pay-note" name="note" className="input w-full" /></div>
                <SubmitButton className="btn-primary col-span-2">Simpan pembayaran</SubmitButton>
              </ActionForm>
            </Card>
          )}
          {!inv.voidedAt && inv.payments.length === 0 && (
            <ActionForm action={voidInvoiceAction} confirm="Batalkan faktur ini? Barangnya bisa ditagih ulang.">
              <input type="hidden" name="id" value={inv.id} />
              <SubmitButton className="btn-ghost w-full" icon={<Ban aria-hidden className="size-4" />}>Batalkan faktur</SubmitButton>
            </ActionForm>
          )}
        </aside>
      </div>
    </>
  );
}
