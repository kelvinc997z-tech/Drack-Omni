import { Plus, ReceiptText } from "lucide-react";
import Link from "next/link";
import { ScrollTabs } from "@/components/scroll-tabs";
import { Tag } from "@/components/sales/bits";
import { Empty, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { dateOnly, number } from "@/lib/format";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE, invoiceStatus, outstandingOf, type InvoiceStatus } from "@/lib/sales/invoices";
import { salesList } from "@/lib/sales/store";

export const metadata = { title: "Faktur penjualan | Drack Omni" };

const TABS: (InvoiceStatus | "all")[] = ["all", "unpaid", "partial", "overdue", "paid", "void"];
const d = (ymd: string) => dateOnly(`${ymd}T12:00:00+07:00`);

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAccess("invoices.manage");
  const sp = await searchParams;
  const db = await getDB();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const all = [...salesList(db, "invoices")].sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.number.localeCompare(a.number)).map((i) => ({ i, s: invoiceStatus(i, today) }));
  const status = (TABS as string[]).includes(sp.status ?? "") ? (sp.status as InvoiceStatus | "all") : "all";
  const rows = all.filter((x) => status === "all" || x.s === status);
  const count = (s: InvoiceStatus | "all") => (s === "all" ? all.length : all.filter((x) => x.s === s).length);
  const order = (id: string) => db.orders.find((o) => o.id === id);
  const newBtn = <Link href="/sales/invoices/new" className="btn-primary"><Plus aria-hidden className="size-4" /> Buat faktur</Link>;

  return (
    <>
      <PageHeader title="Faktur penjualan" subtitle="Tagihan untuk pesanan yang dijual dengan tempo: pesanan dari penawaran, pesanan manual belum bayar, dan servis." actions={newBtn} />
      <ScrollTabs label="Status faktur" activeKey={status} className="-mx-4 mb-4 px-4 py-0.5 md:mx-0 md:px-0">
        <ul className="seg">
          {TABS.map((t) => (
            <li key={t}>
              <Link href={t === "all" ? "/sales/invoices" : `/sales/invoices?status=${t}`} aria-current={status === t ? "page" : undefined} className="seg-item">
                {t === "all" ? "Semua" : INVOICE_STATUS_LABEL[t]}
                <span className="seg-count">{number(count(t))}</span>
              </Link>
            </li>
          ))}
        </ul>
      </ScrollTabs>
      <div className="card">
        {rows.length === 0 ? (
          <Empty icon={<ReceiptText aria-hidden />} title={all.length ? "Tidak ada faktur dengan status ini" : "Belum ada faktur"} action={all.length ? undefined : newBtn}>
            {all.length ? "Pilih status lain." : "Faktur dibuat dari pesanan: penuh atau sebagian barang."}
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-hover">
              <thead><tr><th>Nomor</th><th>Pelanggan</th><th>Pesanan</th><th>Tanggal</th><th>Jatuh tempo</th><th>Status</th><th className="num">Total (Rp)</th><th className="num">Sisa (Rp)</th></tr></thead>
              <tbody>
                {rows.map(({ i, s }) => (
                  <tr key={i.id}>
                    <td><Link href={`/sales/invoices/${i.id}`} className="code whitespace-nowrap text-primary hover:underline">{i.number}</Link></td>
                    <td className="min-w-40">{i.customerId ? <Link href={`/customers/${i.customerId}`} className="hover:underline">{i.customerName}</Link> : i.customerName}</td>
                    <td><Link href={`/orders/${i.orderId}`} className="code text-xs hover:underline">{order(i.orderId)?.externalOrderId ?? "-"}</Link></td>
                    <td className="text-xs whitespace-nowrap text-muted">{d(i.issueDate)}</td>
                    <td className={`text-xs whitespace-nowrap ${s === "overdue" ? "font-semibold text-danger" : ""}`}>{d(i.dueDate)}</td>
                    <td><Tag tone={INVOICE_STATUS_TONE[s]}>{INVOICE_STATUS_LABEL[s]}</Tag></td>
                    <td className="num">{number(i.total)}</td>
                    <td className="num font-semibold">{number(outstandingOf(i))}</td>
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
