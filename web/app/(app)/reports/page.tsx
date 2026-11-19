import { Boxes, Coins, Download, Percent, ShoppingBag, Store, Trophy, Wallet } from "lucide-react";
import { Card, ChannelBadge, Empty, PageHeader, ProductCell, Stat, StatRow } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { number, rupiah } from "@/lib/format";
import { buildReport, parseRange } from "@/lib/reports";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const sp = await searchParams;
  await requireAccess("reports.view");
  const db = await getDB();
  const { from, to, fromKey, toKey } = parseRange(sp.from, sp.to);
  const r = buildReport(db, from, to);
  const margin = r.total.revenue ? Math.round((r.total.profit / r.total.revenue) * 100) : 0;

  return (
    <>
      <PageHeader
        title="Laporan Penjualan"
        subtitle="Omzet = subtotal produk (tanpa ongkir) dari pesanan yang dibayar & tidak dibatalkan"
        actions={
          <a className="btn" href={`/reports/export?from=${fromKey}&to=${toKey}`} download>
            <Download aria-hidden className="size-4" />
            Export CSV
          </a>
        }
      />
      <form action="/reports" className="card mb-4 flex flex-wrap items-end gap-3 p-3" aria-label="Periode laporan">
        <div className="min-w-0 flex-1 sm:flex-none">
          <label htmlFor="r-from" className="label">Dari</label>
          <input id="r-from" type="date" name="from" defaultValue={fromKey} className="input w-full" />
        </div>
        <div className="min-w-0 flex-1 sm:flex-none">
          <label htmlFor="r-to" className="label">Sampai</label>
          <input id="r-to" type="date" name="to" defaultValue={toKey} className="input w-full" />
        </div>
        <button className="btn-primary max-sm:w-full">Terapkan</button>
      </form>

      <StatRow>
        <Stat icon={<Wallet />} label="Omzet" value={rupiah(r.total.revenue)} />
        <Stat icon={<ShoppingBag />} label="Pesanan" value={number(r.total.orders)} hint={`${number(r.total.cancelled)} dibatalkan`} />
        <Stat icon={<Percent />} label="Biaya platform" value={rupiah(r.total.fees)} />
        <Stat icon={<Boxes />} label="HPP" value={rupiah(r.total.cogs)} />
        <Stat icon={<Coins />} label="Laba kotor" value={rupiah(r.total.profit)} hint={`margin ${margin}%`} tone={r.total.profit < 0 ? "danger" : "good"} />
      </StatRow>

      <Card icon={<Store />} title="Per toko" description="Termasuk pesanan manual (WhatsApp, Instagram, offline)" className="mt-4">
        {r.perStore.length === 0 ? (
          <Empty title="Belum ada toko">Hubungkan toko di halaman Toko Terhubung.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-hover">
              <thead><tr><th>Toko</th><th className="num">Pesanan</th><th className="num">Unit</th><th className="num">Omzet</th><th className="num">Biaya platform</th><th className="num">HPP</th><th className="num">Laba kotor</th><th className="num">AOV</th></tr></thead>
              <tbody>
                {r.perStore.map((s) => (
                  <tr key={s.store.id}>
                    <td className="whitespace-nowrap"><ChannelBadge channel={s.store.channel} compact /> <span className="ml-1 font-medium">{s.store.name}</span></td>
                    <td className="num">{number(s.orders)}</td>
                    <td className="num">{number(s.units)}</td>
                    <td className="num">{rupiah(s.revenue)}</td>
                    <td className="num">{rupiah(s.fees)}</td>
                    <td className="num">{rupiah(s.cogs)}</td>
                    <td className={`num font-semibold ${s.profit < 0 ? "text-danger" : ""}`}>{rupiah(s.profit)}</td>
                    <td className="num">{rupiah(s.aov)}</td>
                  </tr>
                ))}
                {r.manual.orders + r.manual.cancelled > 0 && (
                  <tr>
                    <td className="whitespace-nowrap"><ChannelBadge channel="manual" compact /> <span className="ml-1 font-medium">Pesanan manual</span></td>
                    <td className="num">{number(r.manual.orders)}</td>
                    <td className="num">{number(r.manual.units)}</td>
                    <td className="num">{rupiah(r.manual.revenue)}</td>
                    <td className="num">{rupiah(r.manual.fees)}</td>
                    <td className="num">{rupiah(r.manual.cogs)}</td>
                    <td className={`num font-semibold ${r.manual.profit < 0 ? "text-danger" : ""}`}>{rupiah(r.manual.profit)}</td>
                    <td className="num">{rupiah(r.manual.aov)}</td>
                  </tr>
                )}
                {r.pos.orders + r.pos.cancelled > 0 && (
                  <tr>
                    <td className="whitespace-nowrap"><ChannelBadge channel="manual" compact /> <span className="ml-1 font-medium">Kasir (POS)</span></td>
                    <td className="num">{number(r.pos.orders)}</td>
                    <td className="num">{number(r.pos.units)}</td>
                    <td className="num">{rupiah(r.pos.revenue)}</td>
                    <td className="num">{rupiah(r.pos.fees)}</td>
                    <td className="num">{rupiah(r.pos.cogs)}</td>
                    <td className={`num font-semibold ${r.pos.profit < 0 ? "text-danger" : ""}`}>{rupiah(r.pos.profit)}</td>
                    <td className="num">{rupiah(r.pos.aov)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card icon={<Trophy />} title="Penjualan per produk" description="Urut omzet tertinggi" className="mt-4">
        {r.products.length === 0 ? (
          <Empty title="Tidak ada penjualan di periode ini">Ubah rentang tanggal di atas untuk melihat periode lain.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-hover">
              <thead><tr><th className="w-10 num">#</th><th>Produk</th><th className="num">Unit</th><th className="num">Omzet</th><th className="num">Kontribusi</th></tr></thead>
              <tbody>
                {r.products.map((p, i) => {
                  const share = r.total.revenue ? (p.revenue / r.total.revenue) * 100 : 0;
                  return (
                    <tr key={p.sku + p.name}>
                      <td className="num text-muted">{i + 1}</td>
                      <td className="min-w-56"><ProductCell name={p.name} sku={p.sku} thumb={false} /></td>
                      <td className="num">{number(p.qty)}</td>
                      <td className="num">{rupiah(p.revenue)}</td>
                      <td className="num">
                        <span className="inline-flex items-center justify-end gap-2">
                          <span aria-hidden className="soft-inset hidden h-2 w-16 overflow-hidden rounded-full sm:block">
                            <span className="block h-full bg-primary" style={{ width: `${share}%` }} />
                          </span>
                          <span className="w-12">{share.toFixed(1)}%</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
