import { Download, HandCoins } from "lucide-react";
import Link from "next/link";
import { Card, Empty, PageHeader, Stat, StatRow } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { dateOnly, number, rupiah } from "@/lib/format";
import { AGING_KEYS, AGING_LABEL, agingSummary, receivableRows, uninvoiced } from "@/lib/sales/receivables";

export const metadata = { title: "Piutang | Drack Omni" };
const d = (ymd: string) => dateOnly(`${ymd}T12:00:00+07:00`);

export default async function ReceivablesPage() {
  await requireAccess("receivables.manage");
  const db = await getDB();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const rows = receivableRows(db, today);
  const s = agingSummary(rows);
  const notBilled = uninvoiced(db);

  return (
    <>
      <PageHeader
        title="Piutang"
        subtitle="Sisa tagihan pelanggan per faktur, diurutkan dari yang paling lama lewat jatuh tempo."
        actions={<a href="/sales/receivables/export" className="btn" download><Download aria-hidden className="size-4" /> Unduh CSV</a>}
      />
      <StatRow className="mb-4 md:mb-5">
        <Stat label="Total piutang" value={rupiah(s.total)} hint={`${number(rows.length)} faktur terbuka`} />
        <Stat label="Lewat jatuh tempo" value={rupiah(s.overdueAmount)} hint={`${number(s.overdueCount)} faktur`} tone={s.overdueCount ? "danger" : "default"} />
        <Stat label="Belum jatuh tempo" value={rupiah(s.by.current.amount)} />
        <Stat label="Belum ditagih" value={rupiah(notBilled.reduce((a, x) => a + x.amount, 0))} hint={`${number(notBilled.length)} pesanan tempo tanpa faktur`} tone={notBilled.length ? "warn" : "default"} href={notBilled.length ? "/sales/invoices/new" : undefined} />
      </StatRow>

      <Card icon={<HandCoins />} title="Umur piutang" className="mb-4">
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr>{AGING_KEYS.map((k) => <th key={k} className="num">{AGING_LABEL[k]} (Rp)</th>)}</tr></thead>
            <tbody><tr>{AGING_KEYS.map((k) => <td key={k} className={`num ${k !== "current" && s.by[k].amount ? "font-semibold text-danger" : ""}`}>{number(s.by[k].amount)}<div className="text-xs font-normal text-muted">{number(s.by[k].count)} faktur</div></td>)}</tr></tbody>
          </table>
        </div>
      </Card>

      <Card title="Faktur terbuka">
        {rows.length === 0 ? (
          <Empty title="Tidak ada piutang">Semua faktur sudah lunas.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-hover">
              <thead><tr><th>Faktur</th><th>Pelanggan</th><th>Jatuh tempo</th><th>Umur</th><th className="num">Total (Rp)</th><th className="num">Dibayar (Rp)</th><th className="num">Sisa (Rp)</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.invoiceId}>
                    <td><Link href={`/sales/invoices/${r.invoiceId}`} className="code whitespace-nowrap text-primary hover:underline">{r.number}</Link></td>
                    <td className="min-w-40">{r.customerId ? <Link href={`/customers/${r.customerId}`} className="hover:underline">{r.customer}</Link> : r.customer}</td>
                    <td className="text-xs whitespace-nowrap">{d(r.dueDate)}</td>
                    <td className={`text-sm whitespace-nowrap ${r.daysOverdue ? "font-semibold text-danger" : "text-muted"}`}>{r.daysOverdue ? `Lewat ${r.daysOverdue} hari` : AGING_LABEL.current}</td>
                    <td className="num">{number(r.total)}</td>
                    <td className="num">{number(r.paid)}</td>
                    <td className="num font-semibold">{number(r.outstanding)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={6}>Total</td><td className="num font-semibold">{number(s.total)}</td></tr></tfoot>
            </table>
          </div>
        )}
      </Card>

      {notBilled.length > 0 && (
        <Card title="Belum ditagih" description="Pesanan tempo yang sudah tercatat sebagai omzet tapi belum seluruhnya dibuatkan faktur." className="mt-4">
          <ul className="divide-y divide-border">
            {notBilled.map(({ order, amount }) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
                <span className="text-sm"><span className="code">{order.externalOrderId}</span> · {order.buyerName} · {rupiah(amount)}</span>
                <Link href={`/sales/invoices/new?order=${order.id}`} className="btn btn-sm">Buat faktur</Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
