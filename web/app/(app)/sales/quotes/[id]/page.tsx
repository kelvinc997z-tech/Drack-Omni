import { Ban, PackageCheck, Send } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelQuoteAction, convertQuoteAction } from "@/app/sales-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { SalesFlow } from "@/components/sales/flow";
import { QuoteSendButtons } from "@/components/sales/send-buttons";
import { Tag, TotalsList } from "@/components/sales/bits";
import { Card, PageHeader, ProductCell } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { businessNameOf } from "@/lib/auth/tenants";
import { getDB } from "@/lib/data";
import { dateOnly, dateTime, number } from "@/lib/format";
import { mailtoLink, waLink } from "@/lib/inventory/po-send";
import { EMAIL_RE } from "@/lib/inventory/supplier-profile";
import { activeInvoices, orderFullyPaid } from "@/lib/sales/invoices";
import { QUOTE_STATUS_LABEL, QUOTE_STATUS_TONE, quoteMessage, quoteTotals, quoteView } from "@/lib/sales/quotes";
import { salesList } from "@/lib/sales/store";

export const metadata = { title: "Penawaran | Drack Omni" };

export default async function QuoteDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { role, tenantId } = await requireAccess("quotes.manage");
  const db = await getDB();
  const q = salesList(db, "quotes").find((x) => x.id === id);
  if (!q) notFound();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const view = quoteView(q, today);
  const c = salesList(db, "customers").find((x) => x.id === q.customerId);
  const t = quoteTotals(q, q.tax);
  const order = q.orderId ? db.orders.find((o) => o.id === q.orderId) : undefined;
  const invoices = order ? activeInvoices(db, order.id) : [];
  const paid = order ? orderFullyPaid(db, order) : false;
  const step = paid ? 3 : invoices.length ? 3 : order ? 2 : view === "sent" ? 0 : 0;
  const open = view === "draft" || view === "sent";
  const business = businessNameOf(tenantId) || db.settings.businessName || "Toko kami";
  const message = quoteMessage(db, q, business);
  const wa = c?.phone && /^628\d{7,11}$/.test(c.phone) ? waLink(c.phone, message) : null;
  const mail = c?.email && EMAIL_RE.test(c.email) ? mailtoLink(c.email, `Penawaran ${q.number} - ${business}`, message) : null;
  const free = (sku: string) => { const r = db.stock.find((s) => s.sku === sku && s.warehouseId === q.warehouseId); return r ? r.onHand - r.reserved : 0; };
  const short = q.lines.filter((l) => free(l.sku) < l.qty);

  return (
    <>
      <PageHeader
        title={<span className="font-mono">{q.number}</span>}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <Tag tone={QUOTE_STATUS_TONE[view]}>{QUOTE_STATUS_LABEL[view]}</Tag>
            {c ? <Link href={`/customers/${c.id}`} className="text-primary hover:underline">{c.name}</Link> : "Pelanggan dihapus"}
            · Berlaku sampai {dateOnly(`${q.validUntil}T12:00:00+07:00`)}
            {q.sentAt && <span className="text-muted">· Dikirim {dateTime(q.sentAt)}</span>}
          </span>
        }
        back={{ href: "/sales/quotes", label: "Semua penawaran" }}
      />
      <SalesFlow current={step} complete={paid} className="mb-4" />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4">
          {view !== "cancelled" && (
            <Card icon={<Send />} title="1. Kirim ke pelanggan" description={q.sentAt ? "Sudah dikirim. Kirim ulang bila perlu." : "WhatsApp dan email terbuka di perangkat Anda dengan pesan terisi."} actions={<QuoteSendButtons quoteId={q.id} wa={wa} mail={mail} printHref={`/sales/quotes/${q.id}/print`} customerHref={c ? `/customers/${c.id}` : "/customers"} canMark={open} />}>
              <details className="px-4 py-3 md:px-5">
                <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-primary md:min-h-8">Lihat isi pesan</summary>
                <pre className="mt-2 overflow-x-auto rounded-md soft-inset p-3 font-sans text-sm whitespace-pre-wrap">{message}</pre>
              </details>
            </Card>
          )}
          <Card title="Barang">
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Produk</th><th className="num">Jumlah</th><th className="num">Harga (Rp)</th><th className="num">Subtotal (Rp)</th>{open && <th className="num">Stok bebas</th>}</tr></thead>
                <tbody>
                  {q.lines.map((l) => (
                    <tr key={l.sku}>
                      <td className="min-w-52"><ProductCell name={l.name} sku={l.sku} /></td>
                      <td className="num">{number(l.qty)}</td>
                      <td className="num">{number(l.price)}</td>
                      <td className="num">{number(l.qty * l.price)}</td>
                      {open && <td className={`num ${free(l.sku) < l.qty ? "font-semibold text-danger" : "text-muted"}`}>{number(Math.max(0, free(l.sku)))}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {q.note && <p className="border-t border-border px-4 py-3 text-sm text-muted md:px-5">Catatan: {q.note}</p>}
          </Card>
        </div>

        <aside className="min-w-0 space-y-4">
          <Card title="Ringkasan">
            <div className="p-4 md:p-5">
              <TotalsList gross={t.gross} discounts={t.discount ? [{ label: "Diskon", amount: t.discount }] : []} tax={t.tax} shipping={q.shippingFee} total={t.total} />
            </div>
          </Card>
          <Card icon={<PackageCheck />} title="2. Jadikan pesanan">
            <div className="space-y-3 p-4 md:p-5 text-sm">
              {order ? (
                <>
                  <p>Sudah jadi pesanan <Link href={`/orders/${order.id}`} className="code whitespace-nowrap text-primary hover:underline">{order.externalOrderId}</Link>.</p>
                  {can(role, "invoices.manage") ? (
                    invoices.length ? (
                      <ul className="space-y-1">{invoices.map((i) => <li key={i.id}><Link href={`/sales/invoices/${i.id}`} className="code whitespace-nowrap text-primary hover:underline">{i.number}</Link></li>)}</ul>
                    ) : (
                      <Link href={`/sales/invoices/new?order=${order.id}`} className="btn-primary w-full">3. Buat faktur</Link>
                    )
                  ) : (
                    <p className="text-muted">Faktur dibuat oleh Owner/Admin.</p>
                  )}
                </>
              ) : open ? (
                <>
                  <p className="text-muted">Pelanggan sudah setuju? Stok dipesan dari gudang penawaran, pesanan masuk Perlu Diproses dengan status bayar Belum bayar.</p>
                  {short.length > 0 && <p className="text-danger">Stok belum cukup: {short.map((l) => l.sku).join(", ")}.</p>}
                  <ActionForm action={convertQuoteAction}>
                    <input type="hidden" name="id" value={q.id} />
                    <SubmitButton className="btn-primary w-full" icon={<PackageCheck aria-hidden className="size-4" />}>Jadikan pesanan</SubmitButton>
                  </ActionForm>
                </>
              ) : (
                <p className="text-muted">{view === "expired" ? "Penawaran sudah lewat tanggal berlaku. Buat penawaran baru dengan harga terkini." : "Penawaran dibatalkan."}</p>
              )}
            </div>
          </Card>
          {open && (
            <ActionForm action={cancelQuoteAction} confirm="Batalkan penawaran ini?">
              <input type="hidden" name="id" value={q.id} />
              <SubmitButton className="btn-ghost w-full" icon={<Ban aria-hidden className="size-4" />}>Batalkan penawaran</SubmitButton>
            </ActionForm>
          )}
        </aside>
      </div>
    </>
  );
}
