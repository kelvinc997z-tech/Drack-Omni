import { Plus, Undo2 } from "lucide-react";
import Link from "next/link";
import { ReturnBadge } from "@/components/fulfilment/bits";
import { ChannelBadge, Empty, PageHeader, Stat } from "@/components/ui";
import { getDB } from "@/lib/data";
import { listReturns, orderChannel, RETURN_STATUS_LABEL } from "@/lib/fulfilment/common";
import { dateTime, number, rupiah } from "@/lib/format";
import type { ReturnStatus } from "@/lib/types";
import { ScrollTabs } from "@/components/scroll-tabs";

const TABS: (ReturnStatus | "all")[] = ["all", "requested", "received", "completed", "rejected"];

export default async function ReturnsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const sp = await searchParams;
  const db = await getDB();
  const all = [...listReturns(db)].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const status = (TABS as string[]).includes(sp.status ?? "") ? (sp.status as ReturnStatus | "all") : "all";
  const rows = all.filter((r) => status === "all" || r.status === status);
  const count = (s: ReturnStatus | "all") => (s === "all" ? all.length : all.filter((r) => r.status === s).length);
  const refunded = all.filter((r) => r.status === "completed").reduce((a, r) => a + r.refundAmount, 0);
  const units = (cond: "sellable" | "damaged") => all.filter((r) => r.status === "received" || r.status === "completed").reduce((a, r) => a + r.items.filter((i) => i.condition === cond).reduce((b, i) => b + i.qty, 0), 0);

  return (
    <>
      <PageHeader
        title="Retur"
        subtitle="Pengembalian barang dari pembeli: terima di gudang, kembalikan stok yang layak jual, catat refund."
        actions={
          <Link href="/returns/new" className="btn-primary">
            <Plus aria-hidden className="size-4" />
            Ajukan retur
          </Link>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:mb-5 lg:grid-cols-4">
        <Stat label="Menunggu barang" value={number(count("requested"))} tone={count("requested") ? "warn" : "default"} href="/returns?status=requested" />
        <Stat label="Perlu refund" value={number(count("received"))} href="/returns?status=received" />
        <Stat label="Unit kembali ke stok" value={number(units("sellable"))} hint={`${number(units("damaged"))} unit rusak`} />
        <Stat label="Total refund" value={rupiah(refunded)} hint="Retur selesai" />
      </div>

      <ScrollTabs label="Status retur" activeKey={status} className="-mx-4 mb-4 px-4 py-0.5 md:mx-0 md:px-0">
        <ul className="seg">
          {TABS.map((t) => (
            <li key={t}>
              <Link href={t === "all" ? "/returns" : `/returns?status=${t}`} aria-current={status === t ? "page" : undefined} className="seg-item">
                {t === "all" ? "Semua" : RETURN_STATUS_LABEL[t]}
                <span className="seg-count">{number(count(t))}</span>
              </Link>
            </li>
          ))}
        </ul>
      </ScrollTabs>

      <div className="card">
        {rows.length === 0 ? (
          <Empty icon={<Undo2 aria-hidden />} title={status === "all" ? "Belum ada retur" : `Tidak ada retur "${RETURN_STATUS_LABEL[status]}"`} action={<Link href="/returns/new" className="btn">Ajukan retur</Link>}>
            Retur dibuat dari pesanan yang sudah dikirim atau selesai.
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-hover">
              <thead><tr><th>Retur</th><th>Pesanan</th><th>Barang</th><th>Alasan</th><th>Status</th><th className="num">Refund</th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const o = db.orders.find((x) => x.id === r.orderId);
                  const ch = o ? orderChannel(db, o) : null;
                  return (
                    <tr key={r.id}>
                      <td className="whitespace-nowrap">
                        <Link href={`/returns/${r.id}`} className="code font-medium text-primary hover:underline">{r.number}</Link>
                        <div className="text-xs text-muted">{dateTime(r.createdAt)}</div>
                      </td>
                      <td className="whitespace-nowrap">
                        {ch && <ChannelBadge channel={ch} compact />}{" "}
                        {o ? <Link href={`/orders/${o.id}`} className="code hover:underline">{o.externalOrderId}</Link> : <span className="text-muted">(pesanan dihapus)</span>}
                        <div className="text-xs text-muted">{o?.buyerName}</div>
                      </td>
                      <td className="min-w-48">
                        <ul className="space-y-0.5 text-sm">
                          {r.items.map((i, k) => (
                            <li key={k}>{i.name} <span className="text-muted">× {i.qty}</span> <span className={`text-xs font-medium ${i.condition === "damaged" ? "text-danger" : "text-success"}`}>{i.condition === "damaged" ? "Rusak" : "Layak jual"}</span></li>
                          ))}
                        </ul>
                      </td>
                      <td className="min-w-40 text-sm">{r.reason}</td>
                      <td><ReturnBadge status={r.status} /></td>
                      <td className="num">{rupiah(r.refundAmount)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
