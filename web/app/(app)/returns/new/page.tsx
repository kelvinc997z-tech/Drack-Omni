import { Search, Undo2 } from "lucide-react";
import Link from "next/link";
import { ReturnForm } from "@/components/fulfilment/return-form";
import { Card, ChannelBadge, Empty, PageHeader, StatusBadge } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { orderChannel, orderStoreName } from "@/lib/fulfilment/common";
import { canReturn, returnedQty } from "@/lib/fulfilment/returns";
import { dateTime } from "@/lib/format";
import { normalizeCode } from "@/lib/fulfilment/packing";

export default async function NewReturnPage({ searchParams }: { searchParams: Promise<{ order?: string; q?: string }> }) {
  const sp = await searchParams;
  await requireAccess("orders.note");
  const db = await getDB();
  const q = normalizeCode(sp.q ?? "");
  const order = sp.order ? db.orders.find((o) => o.id === sp.order) : undefined;

  if (!order) {
    const hits = q
      ? db.orders.filter((o) => canReturn(o.status) && [o.externalOrderId, o.trackingNo ?? "", o.buyerName].some((v) => normalizeCode(v).includes(q))).slice(0, 20)
      : [];
    return (
      <>
        <PageHeader title="Ajukan retur" subtitle="Cari pesanan yang sudah dikirim atau selesai." back={{ href: "/returns", label: "Kembali ke retur" }} />
        <Card>
          <form action="/returns/new" role="search" className="flex flex-wrap gap-2 p-4 md:p-5">
            <div className="relative min-w-0 flex-1 basis-64">
              <label htmlFor="rt-q" className="sr-only">No. pesanan, resi, atau pembeli</label>
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
              <input id="rt-q" name="q" type="search" defaultValue={sp.q} autoFocus placeholder="No. pesanan, resi, atau nama pembeli" className="input w-full rounded-full pl-10" />
            </div>
            <button className="btn-soft">Cari</button>
          </form>
          {!q && <p className="-mt-2 px-4 pb-4 text-xs text-muted md:px-5 md:pb-5">Scan resi dari paket yang kembali, atau ketik no. pesanan. Hanya pesanan Dalam Pengiriman atau Selesai yang bisa diretur.</p>}
          {q && hits.length === 0 && <Empty icon={<Undo2 aria-hidden />} title="Pesanan tidak ditemukan">Retur hanya bisa dibuat untuk pesanan berstatus Dalam Pengiriman atau Selesai.</Empty>}
          {hits.length > 0 && (
            <ul className="divide-y divide-border border-t border-border">
              {hits.map((o) => {
                const ch = orderChannel(db, o);
                return (
                  <li key={o.id}>
                    <Link href={`/returns/new?order=${o.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-surface-2 md:px-5">
                      {ch && <ChannelBadge channel={ch} compact />}
                      <span className="code font-medium">{o.externalOrderId}</span>
                      <StatusBadge status={o.status} />
                      <span className="flex-1 text-sm text-muted">{o.buyerName} · {dateTime(o.createdAt)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </>
    );
  }

  const done = returnedQty(db, order.id);
  const lines = order.items.map((i, index) => ({ index, sku: i.sku, name: i.name, price: i.price, ordered: i.qty, left: i.qty - (done.get(index) ?? 0) }));
  const ch = orderChannel(db, order);
  return (
    <>
      <PageHeader
        title="Ajukan retur"
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            {ch && <ChannelBadge channel={ch} />}
            <Link href={`/orders/${order.id}`} className="code text-primary hover:underline">{order.externalOrderId}</Link>
            <span>{orderStoreName(db, order)} · {order.buyerName}</span>
          </span>
        }
        back={{ href: `/orders/${order.id}`, label: "Kembali ke pesanan" }}
      />
      {!canReturn(order.status) ? (
        <Card><Empty icon={<Undo2 aria-hidden />} title="Pesanan ini belum bisa diretur">Retur hanya untuk pesanan yang sudah diserahkan ke kurir atau selesai.</Empty></Card>
      ) : lines.every((l) => l.left === 0) ? (
        <Card><Empty icon={<Undo2 aria-hidden />} title="Semua barang sudah diretur">Lihat retur yang ada di halaman detail pesanan.</Empty></Card>
      ) : (
        <ReturnForm orderId={order.id} lines={lines} />
      )}
    </>
  );
}
