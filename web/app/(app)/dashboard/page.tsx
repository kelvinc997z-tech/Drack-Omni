import { ChartColumn, ChevronRight, CircleCheck, RefreshCw, ShoppingBag, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import { pullOrdersAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { RevenueChart } from "@/components/revenue-chart";
import { Card, CardLink, ChannelBadge, Empty, PageHeader, ProductCell, Stat } from "@/components/ui";
import { channelOf, dailyByChannel, ordersInRange, summarize, topProducts } from "@/lib/analytics";
import { getDB } from "@/lib/data";
import { stockOf } from "@/lib/erp";
import { dayKey, number, rupiah } from "@/lib/format";
import type { OrderChannel } from "@/lib/fulfilment/common";

const CHANNEL_BAR: Record<OrderChannel, string> = { shopee: "bg-ch-shopee", tiktok: "bg-ch-tiktok", tokopedia: "bg-ch-tokopedia", manual: "bg-ch-manual" };

export default async function Dashboard() {
  const db = await getDB();
  const now = new Date();
  const today = dayKey(now);
  const todayOrders = db.orders.filter((o) => dayKey(o.createdAt) === today);
  const last30 = ordersInRange(db, new Date(now.getTime() - 30 * 86400000), now);
  const prev30 = ordersInRange(db, new Date(now.getTime() - 60 * 86400000), new Date(now.getTime() - 30 * 86400000));
  const sToday = summarize(db, todayOrders);
  const s30 = summarize(db, last30);
  const sPrev = summarize(db, prev30);
  const growth = sPrev.revenue ? Math.round(((s30.revenue - sPrev.revenue) / sPrev.revenue) * 100) : null;

  const counts = {
    unpaid: db.orders.filter((o) => o.status === "unpaid").length,
    to_process: db.orders.filter((o) => o.status === "to_process").length,
    ready_to_ship: db.orders.filter((o) => o.status === "ready_to_ship").length,
  };
  const unmapped = db.listings.filter((l) => !l.sku).length;
  const lowStock = db.products
    .map((p) => ({ p, s: stockOf(db, p.sku) }))
    .filter(({ s }) => s.available <= db.settings.lowStockThreshold)
    .sort((a, b) => a.s.available - b.s.available);

  const byChannel = (["shopee", "tiktok", "tokopedia", "manual"] as OrderChannel[]).map((c) => {
    const s = summarize(db, last30.filter((o) => channelOf(db, o) === c));
    return { c, ...s, share: s30.revenue ? (s.revenue / s30.revenue) * 100 : 0 };
  });
  const top = topProducts(db, last30, 6);

  // The work queue is the first read: what staff must act on before anything else.
  const queue = [
    { href: "/orders?status=to_process", label: "Perlu diproses", note: "Atur pengiriman sebelum batas kirim", n: counts.to_process, tone: "warning" as const, lead: true },
    { href: "/orders?status=ready_to_ship", label: "Siap kirim", note: "Menunggu diserahkan ke kurir", n: counts.ready_to_ship, tone: "primary" as const },
    { href: "/orders?status=unpaid", label: "Belum dibayar", note: "Belum bisa diproses", n: counts.unpaid, tone: "neutral" as const },
    { href: "/listings?filter=unmapped", label: "Listing belum di-mapping", note: "Stok listing ini tidak ikut sinkron", n: unmapped, tone: "danger" as const },
    { href: "/inventory", label: `Stok menipis (≤ ${db.settings.lowStockThreshold})`, note: "SKU perlu restock", n: lowStock.length, tone: "warning" as const },
  ];
  const toneText = { warning: "text-warning", primary: "text-primary", neutral: "text-fg", danger: "text-danger" };

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={`${db.stores.length} toko terhubung · angka penjualan 30 hari terakhir`}
        actions={
          <ActionForm action={pullOrdersAction}>
            <SubmitButton icon={<RefreshCw aria-hidden className="size-4" />}>Tarik pesanan terbaru</SubmitButton>
          </ActionForm>
        }
      />

      <section aria-labelledby="antrian">
        <h2 id="antrian" className="mb-3 text-[15px] font-semibold">
          Perlu tindakan
        </h2>
        <ul className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-5">
          {queue.map((q) => (
            <li key={q.href + q.label} className={q.lead ? "max-lg:col-span-2" : ""}>
              <Link
                href={q.href}
                className={`card card-lift group flex h-full min-h-28 flex-col justify-between gap-3 px-4 py-4 md:px-5 ${q.lead && q.n ? "border-primary/20 bg-primary text-on-primary" : ""}`}
              >
                <span className={`flex items-start justify-between gap-2 text-[13px] font-medium ${q.lead && q.n ? "text-on-primary" : "text-neutral-strong"}`}>
                  {q.label}
                  <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full transition-transform duration-150 group-hover:translate-x-0.5 ${q.lead && q.n ? "bg-on-primary/15" : "bg-surface-2 text-muted"}`}>
                    <ChevronRight className="size-4" />
                  </span>
                </span>
                <span>
                  <span className={`block font-semibold tracking-tight tabular-nums ${q.lead ? "text-[34px] leading-none" : "text-[28px] leading-none"} ${q.lead && q.n ? "text-on-primary" : q.n ? toneText[q.tone] : "text-muted"}`}>{number(q.n)}</span>
                  <span className={`mt-1.5 block text-xs ${q.lead && q.n ? "text-on-primary/85" : "text-muted"}`}>{q.n ? q.note : "Tidak ada, aman"}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <h2 className="mt-8 mb-3 text-[15px] font-semibold">Penjualan</h2>
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <Stat label="Omzet hari ini" icon={<Wallet />} href="/reports" value={rupiah(sToday.revenue)} hint={`${number(sToday.orders)} pesanan`} />
        <Stat
          label="Omzet 30 hari"
          icon={<ChartColumn />}
          href="/reports"
          value={rupiah(s30.revenue)}
          hint={
            growth === null ? (
              `${number(s30.orders)} pesanan`
            ) : (
              <span className={`inline-flex items-center gap-1 ${growth >= 0 ? "text-success" : "text-danger"}`}>
                {growth >= 0 ? <TrendingUp aria-hidden className="size-3.5" /> : <TrendingDown aria-hidden className="size-3.5" />}
                {growth >= 0 ? "naik" : "turun"} {Math.abs(growth)}%<span className="text-muted">vs 30 hari sebelumnya</span>
              </span>
            )
          }
        />
        <Stat label="Estimasi laba kotor 30 hari" icon={<TrendingUp />} href="/reports" value={rupiah(s30.profit)} hint="Omzet − HPP − biaya platform" tone="good" />
        <Stat label="Rata-rata nilai pesanan" icon={<ShoppingBag />} href="/reports" value={rupiah(s30.aov)} hint={`${number(s30.units)} unit terjual`} />
      </div>

      <div className="mt-4 grid gap-4 md:mt-5 md:gap-5 xl:grid-cols-3">
        <Card title="Omzet harian per channel" description="30 hari terakhir. Arahkan kursor ke batang untuk rincian." className="xl:col-span-2">
          <div className="p-4 md:p-5">
            <RevenueChart rows={dailyByChannel(db, 30, now)} />
          </div>
        </Card>
        <Card title="Kontribusi per channel" description="30 hari terakhir">
          <div className="px-4 pt-5 md:px-5">
            <div className="flex h-3 gap-1 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={byChannel.map((r) => `${r.c} ${Math.round(r.share)}%`).join(", ")}>
              {byChannel.map((r) => r.share > 0 && <div key={r.c} className={CHANNEL_BAR[r.c]} style={{ width: `${r.share}%` }} />)}
            </div>
          </div>
          <table className="table mt-2">
            <thead>
              <tr>
                <th className="bg-transparent!">Channel</th>
                <th className="num bg-transparent!">Pesanan</th>
                <th className="num bg-transparent!">Omzet</th>
                <th className="num bg-transparent!">Porsi</th>
              </tr>
            </thead>
            <tbody>
              {byChannel.map((r) => (
                <tr key={r.c}>
                  <td><ChannelBadge channel={r.c} /></td>
                  <td className="num">{number(r.orders)}</td>
                  <td className="num">{rupiah(r.revenue)}</td>
                  <td className="num font-medium">{Math.round(r.share)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 md:mt-5 md:gap-5 xl:grid-cols-2">
        <Card title="Produk terlaris" description="30 hari terakhir, urut omzet" actions={<CardLink href="/reports">Lihat laporan</CardLink>}>
          {top.length === 0 ? (
            <Empty title="Belum ada penjualan">Produk terlaris muncul setelah ada pesanan dibayar dalam 30 hari terakhir.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr><th>Produk</th><th className="num">Terjual</th><th className="num">Omzet</th></tr>
                </thead>
                <tbody>
                  {top.map((t) => (
                    <tr key={t.sku + t.name}>
                      <td className="min-w-44"><ProductCell name={t.name} sku={t.sku} /></td>
                      <td className="num">{number(t.qty)}</td>
                      <td className="num">{rupiah(t.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title={`Stok menipis (≤ ${db.settings.lowStockThreshold})`} description="Urut dari stok tersedia paling sedikit" actions={<CardLink href="/inventory">Kelola stok</CardLink>}>
          {lowStock.length === 0 ? (
            <Empty icon={<CircleCheck aria-hidden />} title="Semua stok aman">Tidak ada SKU di bawah batas peringatan. Batas bisa diubah di Pengaturan.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr><th>Produk</th><th className="num">Fisik</th><th className="num">Dipesan</th><th className="num">Tersedia</th></tr>
                </thead>
                <tbody>
                  {lowStock.map(({ p, s }) => (
                    <tr key={p.sku}>
                      <td className="min-w-44"><ProductCell name={p.name} sku={p.sku} href={`/inventory?sku=${encodeURIComponent(p.sku)}`} /></td>
                      <td className="num">{number(s.onHand)}</td>
                      <td className="num">{number(s.reserved)}</td>
                      <td className={`num font-semibold ${s.available === 0 ? "text-danger" : "text-warning"}`}>
                        {s.available === 0 ? "Habis" : number(s.available)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
