import { ChartColumn, ChartPie, ChevronRight, ClipboardList, Coins, Lightbulb, Receipt, RefreshCw, ShoppingBag, TriangleAlert, Trophy, Wallet } from "lucide-react";
import Link from "next/link";
import { pullOrdersAction } from "@/app/actions";
import { insightAction } from "@/app/ai-actions";
import { AiPending } from "@/components/ai/ai-client";
import { AiLabel } from "@/components/ai/ai-ui";
import { InsightLists } from "@/components/ai/insight-view";
import { aiStatus, NO_KEY_MESSAGE } from "@/lib/ai/config";
import { cachedInsight } from "@/lib/ai/service";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Onboarding } from "@/components/onboarding";
import { RevenueChart } from "@/components/revenue-chart";
import { CardLink, ChannelBadge, Empty, PageHeader, ProductCell, Section, Stat } from "@/components/ui";
import { channelOf, dailyByChannel, ordersInRange, summarize, topProducts } from "@/lib/analytics";
import { pendingFor } from "@/lib/approvals";
import { getAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { businessNameOf } from "@/lib/auth/tenants";
import { getDB } from "@/lib/data";
import { stockOf } from "@/lib/erp";
import { dayKey, number, rupiah } from "@/lib/format";
import type { OrderChannel } from "@/lib/fulfilment/common";
import { expiryAlert } from "@/lib/inventory/lots";
import { payablesSummary } from "@/lib/inventory/payables";
import { agingSummary, receivableRows } from "@/lib/sales/receivables";

const CHANNEL_BAR: Record<OrderChannel, string> = { shopee: "bg-ch-shopee", tiktok: "bg-ch-tiktok", tokopedia: "bg-ch-tokopedia", manual: "bg-ch-manual" };
const AS_OF = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const pct = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

/** Change against the comparison period: arrow and color carry direction only, the text names the period. */
function Delta({ now, prev, period }: { now: number; prev: number; period: string }) {
  if (!prev) return <span>Belum ada data {period}</span>;
  const change = ((now - prev) / Math.abs(prev)) * 100;
  if (Math.abs(change) < 0.05) return <span>Tetap dibanding {period}</span>;
  const up = change > 0;
  return (
    <span>
      <span className={`font-semibold tabular-nums ${up ? "text-success" : "text-danger"}`}>
        <span aria-hidden>{up ? "▲" : "▼"} </span>
        <span className="sr-only">{up ? "naik" : "turun"} </span>
        {pct.format(Math.abs(change))}%
      </span>{" "}
      vs {period}
    </span>
  );
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ selamat?: string }> }) {
  const db = await getDB();
  const { selamat } = await searchParams;
  const access = await getAccess();
  const business = access ? businessNameOf(access.tenantId) : "";
  const showOnboarding = db.stores.length === 0 || db.products.length === 0;
  const now = new Date();
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getTime() - 86400000));
  const sToday = summarize(db, db.orders.filter((o) => dayKey(o.createdAt) === today));
  const sYesterday = summarize(db, db.orders.filter((o) => dayKey(o.createdAt) === yesterday));
  const last30 = ordersInRange(db, new Date(now.getTime() - 30 * 86400000), now);
  const prev30 = ordersInRange(db, new Date(now.getTime() - 60 * 86400000), new Date(now.getTime() - 30 * 86400000));
  const s30 = summarize(db, last30);
  const sPrev = summarize(db, prev30);

  // Insight AI tile: Owner/Admin with report access; on demand, cached per day (lib/ai/service.ts).
  const showInsight = can(access?.role, "ai.use") && can(access?.role, "reports.view");
  const ai = aiStatus();
  const insight = showInsight ? cachedInsight(db, "30") : null;

  const counts = {
    unpaid: db.orders.filter((o) => o.status === "unpaid").length,
    to_process: db.orders.filter((o) => o.status === "to_process").length,
    ready_to_ship: db.orders.filter((o) => o.status === "ready_to_ship").length,
  };
  const unmapped = db.listings.filter((l) => !l.sku).length;
  const threshold = db.settings.lowStockThreshold;
  const lowStock = db.products
    .map((p) => ({ p, s: stockOf(db, p.sku) }))
    .filter(({ s }) => s.available <= threshold)
    .sort((a, b) => a.s.available - b.s.available);

  const byChannel = (["shopee", "tiktok", "tokopedia", "manual"] as OrderChannel[]).map((c) => {
    const s = summarize(db, last30.filter((o) => channelOf(db, o) === c));
    return { c, ...s, share: s30.revenue ? (s.revenue / s30.revenue) * 100 : 0 };
  });
  const top = topProducts(db, last30, 6);
  const topQty = top.reduce((a, t) => a + t.qty, 0);
  const topRevenue = top.reduce((a, t) => a + t.revenue, 0);

  // The work queue is the first thing staff act on. Count color marks the kind of work, never decoration.
  const queue = [
    { href: "/orders?status=to_process", label: "Perlu diproses", note: "Atur pengiriman sebelum batas kirim marketplace", n: counts.to_process, tone: "text-warning" },
    { href: "/orders?status=ready_to_ship", label: "Siap kirim", note: "Menunggu diserahkan ke kurir", n: counts.ready_to_ship, tone: "text-primary" },
    { href: "/orders?status=unpaid", label: "Belum dibayar", note: "Belum bisa diproses sampai pembeli membayar", n: counts.unpaid, tone: "text-fg" },
    { href: "/listings?filter=unmapped", label: "Listing belum di-mapping", note: "Stok listing ini tidak ikut sinkron", n: unmapped, tone: "text-danger" },
    { href: "/inventory", label: "Stok menipis", note: `SKU dengan stok tersedia ${threshold} atau kurang`, n: lowStock.length, tone: "text-warning" },
  ];
  // Overdue supplier payables: finance roles only, and only when there is something overdue.
  if (can(access?.role, "finance.view")) {
    const pay = payablesSummary(db, now);
    if (pay.overdueCount) queue.push({ href: "/finance/payables", label: "Hutang pemasok jatuh tempo", note: `${rupiah(pay.overdue)} lewat jatuh tempo`, n: pay.overdueCount, tone: "text-danger" });
  }
  // POs waiting for this user's approval: only for approvers, and only when there are some.
  const approvals = access ? pendingFor(db, { userId: access.session.userId, name: access.session.name, role: access.role }) : 0;
  if (approvals) queue.push({ href: "/purchasing/approvals", label: "PO menunggu persetujuan", note: "Belum bisa dipesan ke pemasok sebelum disetujui", n: approvals, tone: "text-warning" });
  // Lots expired or expiring within 30 days (lot-tracked products only), only when there are any.
  const expiry = expiryAlert(db);
  if (expiry.expired) queue.push({ href: "/lots", label: "Lot kedaluwarsa", note: `${number(expiry.expiredUnits)} unit tidak dijual lagi; buang atau retur ke pemasok`, n: expiry.expired, tone: "text-danger" });
  if (expiry.expiring) queue.push({ href: "/lots", label: "Lot segera kedaluwarsa", note: "Kedaluwarsa dalam 30 hari; jual dulu (FEFO)", n: expiry.expiring, tone: "text-warning" });
  // Overdue customer invoices (Piutang): Owner/Admin only, and only when something is overdue.
  if (can(access?.role, "receivables.manage")) {
    const ar = agingSummary(receivableRows(db, dayKey(now)));
    if (ar.overdueCount) queue.push({ href: "/sales/receivables", label: "Piutang lewat jatuh tempo", note: `${rupiah(ar.overdueAmount)} belum dibayar pelanggan`, n: ar.overdueCount, tone: "text-danger" });
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={
          <>
            Per {AS_OF.format(now)} WIB · penjualan 30 hari terakhir · {number(db.stores.length)} toko terhubung
          </>
        }
        actions={
          <ActionForm action={pullOrdersAction}>
            <SubmitButton icon={<RefreshCw aria-hidden className="size-4" />}>Tarik pesanan terbaru</SubmitButton>
          </ActionForm>
        }
      />

      {showOnboarding && <Onboarding business={business || "bisnis Anda"} stores={db.stores.length} products={db.products.length} welcome={selamat === "1"} />}

      {/* Bento: tile size follows importance. Trend and work queue lead, figures in medium tiles,
          the wide statement tables below. One column on phones, 6 columns on tablets, 12 from lg. */}
      <div className="bento">
        <Section
          id="omzet-harian"
          title="Omzet harian"
          description="30 hari terakhir, dalam rupiah. Arahkan kursor ke batang untuk rincian per channel."
          icon={<ChartColumn />}
          className="tile-accent md:col-span-6 lg:col-span-8 lg:row-span-2"
        >
          <Stat
            label="Omzet 30 hari"
            href="/reports"
            size="lg"
            value={rupiah(s30.revenue)}
            hint={<Delta now={s30.revenue} prev={sPrev.revenue} period="30 hari sebelumnya" />}
            className="-mx-2 mt-2 mb-5 w-fit rounded-md px-2 py-1"
          />
          <RevenueChart rows={dailyByChannel(db, 30, now)} />
          <p className="mt-2 text-xs text-muted">Sumber: pesanan di Drack Omni per tanggal pesanan (WIB), tanpa Belum Bayar dan Dibatalkan.</p>
        </Section>

        <Section id="antrian" title="Antrian kerja" description="Pekerjaan yang menunggu tindakan, saat ini" icon={<ClipboardList />} className="md:col-span-6 lg:col-span-4 lg:row-span-2">
          <ul className="space-y-2.5">
            {queue.map((q) => (
              <li key={q.label}>
                <Link href={q.href} className="group flex min-h-16 items-center gap-3 rounded-lg border border-soft-line px-3.5 py-2.5 shadow-[var(--shadow-raise-sm)] transition-shadow duration-150 hover:shadow-[0_0_0_2px_var(--color-primary),var(--shadow-raise-sm)] active:shadow-[var(--shadow-inset-sm)]">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-fg group-hover:text-primary group-hover:underline">{q.label}</span>
                    <span className="block text-xs text-muted">{q.n ? q.note : "Tidak ada"}</span>
                  </span>
                  <span className={`text-[28px] leading-none font-semibold tabular-nums ${q.n ? q.tone : "text-muted"}`}>{number(q.n)}</span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </Section>

        <Stat className="tile md:col-span-3 lg:col-span-3" label="Omzet hari ini" icon={<Wallet />} href="/reports" value={rupiah(sToday.revenue)} hint={<Delta now={sToday.revenue} prev={sYesterday.revenue} period="kemarin" />} />
        <Stat className="tile md:col-span-3 lg:col-span-3" label="Laba kotor 30 hari" icon={<Coins />} href="/reports" value={rupiah(s30.profit)} tone={s30.profit < 0 ? "danger" : "default"} hint={<Delta now={s30.profit} prev={sPrev.profit} period="30 hari sebelumnya" />} />
        <Stat className="tile md:col-span-3 lg:col-span-3" label="Pesanan 30 hari" icon={<ShoppingBag />} href="/orders?status=all" value={number(s30.orders)} hint={<Delta now={s30.orders} prev={sPrev.orders} period="30 hari sebelumnya" />} />
        <Stat className="tile md:col-span-3 lg:col-span-3" label="Rata-rata per pesanan" icon={<Receipt />} href="/reports" value={rupiah(s30.aov)} hint={`${number(s30.units)} unit terjual`} />
        <p className="-mt-1 text-xs text-muted md:col-span-6 lg:col-span-12">
          Omzet = subtotal pesanan yang sudah dibayar dan tidak dibatalkan, sebelum ongkir. Laba kotor = omzet − biaya platform − HPP.
        </p>

        <Section
          id="terlaris"
          title="Produk terlaris"
          icon={<Trophy />}
          description="30 hari terakhir, diurutkan menurut omzet"
          actions={<CardLink href="/reports">Laporan lengkap</CardLink>}
          className="md:col-span-6 lg:col-span-7 lg:row-span-2"
        >
          {top.length === 0 ? (
            <Empty title="Belum ada penjualan">Produk terlaris muncul setelah ada pesanan dibayar dalam 30 hari terakhir.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-flush">
                <thead>
                  <tr>
                    <th className="w-8 text-right max-sm:hidden">No.</th>
                    <th>Produk</th>
                    <th className="num">Terjual</th>
                    <th className="num">Omzet (Rp)</th>
                    <th className="num max-sm:hidden">Porsi omzet</th>
                  </tr>
                </thead>
                <tbody>
                  {top.map((t, i) => (
                    <tr key={t.sku + t.name}>
                      <td className="text-right text-muted tabular-nums max-sm:hidden">{i + 1}</td>
                      <td className="min-w-44">
                        <ProductCell name={t.name} sku={t.sku} thumb={false} />
                      </td>
                      <td className="num">{number(t.qty)}</td>
                      <td className="num">{number(t.revenue)}</td>
                      <td className="num max-sm:hidden">{s30.revenue ? pct.format((t.revenue / s30.revenue) * 100) : 0}%</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td className="max-sm:hidden" />
                    <td>Total {top.length} produk teratas</td>
                    <td className="num">{number(topQty)}</td>
                    <td className="num">{number(topRevenue)}</td>
                    <td className="num max-sm:hidden">{s30.revenue ? pct.format((topRevenue / s30.revenue) * 100) : 0}%</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Section>

        <Section id="per-channel" title="Omzet per channel" description="30 hari terakhir" icon={<ChartPie />} className="md:col-span-6 lg:col-span-5">
          <div
            className="soft-inset mb-4 flex h-3 w-full overflow-hidden rounded-full p-0.5"
            role="img"
            aria-label={`Porsi omzet: ${byChannel.map((r) => `${r.c} ${pct.format(r.share)}%`).join(", ")}`}
          >
            {byChannel.map((r) => r.share > 0 && <span key={r.c} className={`h-full border-r-2 border-inset first:rounded-l-full last:rounded-r-full last:border-r-0 ${CHANNEL_BAR[r.c]}`} style={{ width: `${r.share}%` }} />)}
          </div>
          <div className="overflow-x-auto">
            <table className="table table-flush">
              <thead>
                <tr>
                  <th>Channel</th>
                  <th className="num max-sm:hidden">Pesanan</th>
                  <th className="num">Omzet (Rp)</th>
                  <th className="num">Porsi</th>
                </tr>
              </thead>
              <tbody>
                {byChannel.map((r) => (
                  <tr key={r.c}>
                    <td>
                      <ChannelBadge channel={r.c} />
                    </td>
                    <td className="num max-sm:hidden">{number(r.orders)}</td>
                    <td className="num">{number(r.revenue)}</td>
                    <td className="num">{pct.format(r.share)}%</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td className="num max-sm:hidden">{number(s30.orders)}</td>
                  <td className="num">{number(s30.revenue)}</td>
                  <td className="num">{s30.revenue > 0 ? "100%" : "0%"}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Section>

        <Section
          id="stok-menipis"
          title="Stok menipis"
          icon={<TriangleAlert />}
          description={`SKU dengan stok tersedia ${threshold} atau kurang, dari semua gudang. Batas diatur di Pengaturan.`}
          actions={<CardLink href="/inventory">Kelola stok</CardLink>}
          className="md:col-span-6 lg:col-span-5"
        >
          {lowStock.length === 0 ? (
            <Empty title="Semua stok di atas batas">Tidak ada SKU dengan stok tersedia {threshold} atau kurang.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-flush">
                <thead>
                  <tr>
                    <th>Produk</th>
                    <th className="num lg:max-2xl:hidden">Fisik</th>
                    <th className="num max-sm:hidden lg:max-2xl:hidden">Dipesan</th>
                    <th className="num">Tersedia</th>
                    <th className="max-sm:hidden lg:max-xl:hidden">Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  {lowStock.map(({ p, s }) => (
                    <tr key={p.sku}>
                      <td className="min-w-44">
                        <ProductCell name={p.name} sku={p.sku} href={`/inventory?sku=${encodeURIComponent(p.sku)}`} thumb={false} />
                      </td>
                      <td className="num lg:max-2xl:hidden">{number(s.onHand)}</td>
                      <td className="num max-sm:hidden lg:max-2xl:hidden">{number(s.reserved)}</td>
                      <td className={`num font-semibold ${s.available === 0 ? "text-danger" : "text-warning"}`}>
                        {number(s.available)}
                        {/* Narrow tile (phones, 1024-1279px): the status moves under the figure instead of its own column */}
                        <span className="mt-1 hidden justify-end max-sm:flex lg:max-xl:flex">{lowStockTag(s.available)}</span>
                      </td>
                      <td className="whitespace-nowrap max-sm:hidden lg:max-xl:hidden">{lowStockTag(s.available)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        {showInsight && (
          <Section
            id="insight-ai"
            title="Insight AI"
            icon={<Lightbulb />}
            description={insight ? `${insight.headline} · 30 hari terakhir` : "Ringkasan 30 hari dari AI, dibuat sesuai permintaan dan disimpan sehari"}
            actions={<CardLink href="/ai/insight">Lihat insight</CardLink>}
            className="md:col-span-6 lg:col-span-12"
          >
            {insight ? (
              <div className="space-y-3">
                <AiLabel>Dibuat oleh AI, cocokkan dengan angka di atas</AiLabel>
                {insight.summary && <p className="text-[15px]">{insight.summary}</p>}
                <InsightLists run={insight} compact />
              </div>
            ) : !ai.enabled ? (
              <p className="text-sm text-muted">AI belum aktif untuk bisnis ini{access?.role === "owner" ? "; cara mengaktifkannya ada di halaman Insight" : ". Minta Owner mengaktifkannya"}. Halaman lain tidak terpengaruh. <span className="sr-only">({NO_KEY_MESSAGE})</span></p>
            ) : (
              <ActionForm action={insightAction} className="space-y-2">
                <input type="hidden" name="period" value="30" />
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <SubmitButton className="btn max-sm:w-full" icon={<Lightbulb aria-hidden className="size-4" />}>Minta AI merangkum 30 hari</SubmitButton>
                  <span className="text-xs text-muted">Biasanya 10–40 detik. AI hanya membaca angka ringkasan; tidak ada data yang berubah.</span>
                </div>
                <AiPending text="AI sedang merangkum 30 hari terakhir. Biasanya 10–40 detik." />
              </ActionForm>
            )}
          </Section>
        )}
      </div>
    </>
  );
}

function lowStockTag(available: number) {
  return available === 0 ? <span className="tag bg-danger-soft text-danger">Habis</span> : <span className="tag bg-warning-soft text-warning">Perlu restock</span>;
}
