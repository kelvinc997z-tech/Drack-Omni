import { ChartColumn, Coins, Download, Landmark, ReceiptText, Store, Wallet } from "lucide-react";
import { Card, PageHeader, Stat, StatRow } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { buildPnl, type PnlLine } from "@/lib/finance/pnl";
import { number, rupiah } from "@/lib/format";
import { parseRange } from "@/lib/reports";
import { monthLabel } from "../ui";
import { ProfitChart } from "./profit-chart";

const LINES: { key: keyof PnlLine; label: string; minus?: boolean; strong?: boolean }[] = [
  { key: "revenue", label: "Omzet" },
  { key: "cogs", label: "HPP", minus: true },
  { key: "fees", label: "Biaya marketplace", minus: true },
  { key: "grossProfit", label: "Laba kotor", strong: true },
  { key: "payoutDiff", label: "Selisih pencairan", minus: true },
  { key: "refunds", label: "Refund retur", minus: true },
  { key: "expenses", label: "Pengeluaran", minus: true },
  { key: "net", label: "Laba bersih", strong: true },
];

const money = (v: number, minus?: boolean) => (minus && v ? `−${rupiah(v)}` : rupiah(v));

export default async function PnlPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireAccess("finance.view");
  const sp = await searchParams;
  const db = await getDB();
  const { from, to, fromKey, toKey } = parseRange(sp.from, sp.to);
  const p = buildPnl(db, from, to);
  const t = p.total;
  const margin = t.revenue ? Math.round((t.net / t.revenue) * 1000) / 10 : 0;
  const units = p.perUnit.filter((u) => u.kind === "store" || LINES.some((l) => u[l.key] !== 0));

  return (
    <>
      <PageHeader
        title="Laba rugi"
        subtitle="Laba bersih = omzet − HPP − biaya marketplace − selisih pencairan − refund retur − pengeluaran"
        actions={
          <a className="btn" href={`/finance/pnl/export?from=${fromKey}&to=${toKey}`} download>
            <Download aria-hidden className="size-4" />
            Export CSV
          </a>
        }
      />

      <form action="/finance/pnl" className="card mb-4 flex flex-wrap items-end gap-3 p-3" aria-label="Periode laba rugi">
        <div className="min-w-0 flex-1 sm:flex-none">
          <label htmlFor="pl-from" className="label">Dari</label>
          <input id="pl-from" type="date" name="from" defaultValue={fromKey} className="input w-full" />
        </div>
        <div className="min-w-0 flex-1 sm:flex-none">
          <label htmlFor="pl-to" className="label">Sampai</label>
          <input id="pl-to" type="date" name="to" defaultValue={toKey} className="input w-full" />
        </div>
        <button className="btn-primary max-sm:w-full">Terapkan</button>
      </form>

      {/* Bento: the four figures as a 2×2 block beside the monthly chart */}
      <div className="bento">
        <StatRow className="stat-grid md:col-span-6 lg:col-span-6">
          <Stat icon={<Wallet />} label="Omzet" value={rupiah(t.revenue)} hint={`${number(t.orders)} pesanan`} />
          <Stat icon={<Coins />} label="Laba kotor" value={rupiah(t.grossProfit)} hint="Setelah HPP dan biaya marketplace" />
          <Stat icon={<ReceiptText />} label="Pengeluaran & refund" value={rupiah(t.expenses + t.refunds)} hint={`Refund ${rupiah(t.refunds)}`} />
          <Stat icon={<Landmark />} label="Laba bersih" value={rupiah(t.net)} hint={`Margin ${margin}%`} tone={t.net < 0 ? "danger" : "good"} />
        </StatRow>

        <Card icon={<ChartColumn />} title="Laba bersih per bulan" description="Arahkan kursor ke batang untuk omzet dan laba bulan itu" className="md:col-span-6 lg:col-span-6">
          <div className="p-4 md:p-5">
            <ProfitChart rows={p.monthly} />
          </div>
        </Card>
      </div>

      <Card icon={<Store />} title="Laba rugi per toko" description="Pengeluaran tanpa toko masuk kolom Umum" className="mt-4">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Pos</th>
                {units.map((u) => (
                  <th key={u.id} className="num min-w-32">{u.name}</th>
                ))}
                <th className="num min-w-32">Total</th>
              </tr>
            </thead>
            <tbody>
              {LINES.map((l) => (
                <tr key={l.key} className={l.strong ? "bg-surface-2 font-semibold" : ""}>
                  <th scope="row" className="text-left font-medium whitespace-nowrap">{l.label}</th>
                  {units.map((u) => (
                    <td key={u.id} className={`num ${l.key === "net" && u.net < 0 ? "text-danger" : ""}`}>{money(u[l.key], l.minus)}</td>
                  ))}
                  <td className={`num ${l.key === "net" && t.net < 0 ? "text-danger" : ""}`}>{money(t[l.key], l.minus)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Per bulan" className="mt-4">
        <div className="overflow-x-auto">
          <table className="table table-hover">
            <thead>
              <tr>
                <th>Bulan</th>
                {LINES.map((l) => (
                  <th key={l.key} className="num whitespace-nowrap">{l.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {p.monthly.map((m) => (
                <tr key={m.month}>
                  <td className="whitespace-nowrap">{monthLabel(m.month)}</td>
                  {LINES.map((l) => (
                    <td key={l.key} className={`num ${l.strong ? "font-semibold" : ""} ${l.key === "net" && m.net < 0 ? "text-danger" : ""}`}>{money(m[l.key], l.minus)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="mt-3 text-xs text-muted">
        Biaya marketplace memakai rincian pencairan bila sudah ada, selain itu estimasi biaya platform pesanan. Refund dihitung dari retur yang selesai; barang retur layak jual kembali ke stok sehingga HPP-nya dikurangkan.
      </p>
    </>
  );
}
