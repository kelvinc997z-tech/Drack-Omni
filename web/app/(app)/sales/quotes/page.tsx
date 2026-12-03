import { FileText, Plus } from "lucide-react";
import Link from "next/link";
import { ScrollTabs } from "@/components/scroll-tabs";
import { SalesFlow } from "@/components/sales/flow";
import { Tag } from "@/components/sales/bits";
import { Empty, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { dateOnly, number } from "@/lib/format";
import { QUOTE_STATUS_LABEL, QUOTE_STATUS_TONE, quoteTotals, quoteView, type QuoteView } from "@/lib/sales/quotes";
import { salesList } from "@/lib/sales/store";

export const metadata = { title: "Penawaran | Drack Omni" };

const TABS: (QuoteView | "all")[] = ["all", "draft", "sent", "converted", "expired", "cancelled"];

export default async function QuotesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAccess("quotes.manage");
  const sp = await searchParams;
  const db = await getDB();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const customers = new Map(salesList(db, "customers").map((c) => [c.id, c.name]));
  const all = [...salesList(db, "quotes")].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((q) => ({ q, v: quoteView(q, today) }));
  const status = (TABS as string[]).includes(sp.status ?? "") ? (sp.status as QuoteView | "all") : "all";
  const rows = all.filter((x) => status === "all" || x.v === status);
  const count = (s: QuoteView | "all") => (s === "all" ? all.length : all.filter((x) => x.v === s).length);
  const newBtn = <Link href="/sales/quotes/new" className="btn-primary"><Plus aria-hidden className="size-4" /> Buat penawaran</Link>;

  return (
    <>
      <PageHeader title="Penawaran" subtitle="Penawaran harga untuk reseller dan pembeli grosir. Setelah disetujui, jadikan pesanan lalu tagih lewat faktur." actions={newBtn} />
      <SalesFlow current={0} className="mb-4" />
      <ScrollTabs label="Status penawaran" activeKey={status} className="-mx-4 mb-4 px-4 py-0.5 md:mx-0 md:px-0">
        <ul className="seg">
          {TABS.map((t) => (
            <li key={t}>
              <Link href={t === "all" ? "/sales/quotes" : `/sales/quotes?status=${t}`} aria-current={status === t ? "page" : undefined} className="seg-item">
                {t === "all" ? "Semua" : QUOTE_STATUS_LABEL[t]}
                <span className="seg-count">{number(count(t))}</span>
              </Link>
            </li>
          ))}
        </ul>
      </ScrollTabs>
      <div className="card">
        {rows.length === 0 ? (
          <Empty icon={<FileText aria-hidden />} title={all.length ? "Tidak ada penawaran dengan status ini" : "Belum ada penawaran"} action={all.length ? undefined : newBtn}>
            {all.length ? "Pilih status lain." : "Buat penawaran untuk pelanggan yang meminta harga grosir atau reseller."}
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-hover">
              <thead><tr><th>Nomor</th><th>Pelanggan</th><th>Dibuat</th><th>Berlaku sampai</th><th>Status</th><th className="num">Total (Rp)</th></tr></thead>
              <tbody>
                {rows.map(({ q, v }) => (
                  <tr key={q.id}>
                    <td><Link href={`/sales/quotes/${q.id}`} className="code whitespace-nowrap text-primary hover:underline">{q.number}</Link></td>
                    <td className="min-w-40">{customers.get(q.customerId) ?? "(pelanggan dihapus)"}</td>
                    <td className="text-xs whitespace-nowrap text-muted">{dateOnly(q.createdAt)}</td>
                    <td className="text-xs whitespace-nowrap">{dateOnly(`${q.validUntil}T12:00:00+07:00`)}</td>
                    <td><Tag tone={QUOTE_STATUS_TONE[v]}>{QUOTE_STATUS_LABEL[v]}</Tag></td>
                    <td className="num">{number(quoteTotals(q, q.tax).total)}</td>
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
