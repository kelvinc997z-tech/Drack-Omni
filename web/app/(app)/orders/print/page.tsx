import { FileText, Printer, Tag } from "lucide-react";
import Link from "next/link";
import { Empty, PageHeader } from "@/components/ui";
import { getDB } from "@/lib/data";
import { dateTime } from "@/lib/format";
import { orderChannel, ORDER_CHANNEL_LABEL, sellerName } from "@/lib/fulfilment/common";
import { Invoices } from "./invoices";
import { PrintButton } from "./print-button";

export default async function PrintPage({ searchParams }: { searchParams: Promise<{ ids?: string; type?: string; size?: string }> }) {
  const { ids = "", type = "label", size: sizeParam } = await searchParams;
  const db = await getDB();
  const wanted = new Set(ids.split(",").filter(Boolean));
  const orders = db.orders.filter((o) => wanted.has(o.id));

  if (type === "invoice") {
    const size = sizeParam === "a5" ? "a5" : "a4";
    return (
      <div className="mx-auto max-w-4xl">
        {/* Paper size and margins for the browser print dialog; one invoice per sheet. */}
        <style>{`@media print { @page { size: ${size === "a5" ? "A5" : "A4"}; margin: ${size === "a5" ? "8mm" : "14mm"}; } }`}</style>
        <div className="no-print">
          <PageHeader
            title="Invoice"
            subtitle={`${orders.length} invoice · satu invoice per halaman ${size.toUpperCase()}`}
            back={{ href: "/orders", label: "Kembali ke pesanan" }}
            actions={
              orders.length > 0 && (
                <>
                  <ul className="seg" aria-label="Ukuran kertas">
                    {(["a4", "a5"] as const).map((k) => (
                      <li key={k}>
                        <Link href={`/orders/print?type=invoice&size=${k}&ids=${encodeURIComponent(ids)}`} aria-current={size === k ? "page" : undefined} className="seg-item">
                          {k.toUpperCase()}
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <PrintButton />
                </>
              )
            }
          />
        </div>
        {orders.length === 0 ? (
          <NothingSelected icon={<FileText aria-hidden />} what="Invoice" />
        ) : (
          <Invoices db={db} orders={orders} size={size} />
        )}
      </div>
    );
  }

  if (type === "picking") {
    // Aggregate quantities per warehouse + SKU so the picker walks the shelves once.
    const map = new Map<string, { warehouse: string; sku: string; name: string; qty: number; orders: Set<string> }>();
    for (const o of orders) for (const i of o.items) {
      const key = `${o.warehouseId}|${i.sku ?? i.name}`;
      const cur = map.get(key) ?? { warehouse: db.warehouses.find((w) => w.id === o.warehouseId)?.name ?? o.warehouseId, sku: i.sku ?? "(belum di-mapping)", name: db.products.find((p) => p.sku === i.sku)?.name ?? i.name, qty: 0, orders: new Set() };
      cur.qty += i.qty;
      cur.orders.add(o.externalOrderId);
      map.set(key, cur);
    }
    const lines = [...map.values()].sort((a, b) => a.warehouse.localeCompare(b.warehouse) || a.sku.localeCompare(b.sku));
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader
          title="Picking List"
          subtitle={`${orders.length} pesanan · dicetak ${dateTime(new Date().toISOString())} · urut gudang lalu SKU`}
          back={{ href: "/orders", label: "Kembali ke pesanan" }}
          actions={lines.length > 0 && <PrintButton />}
        />
        {lines.length === 0 ? (
          <NothingSelected icon={<Printer aria-hidden />} what="Picking list" />
        ) : (
        <div className="card overflow-x-auto print:border-0">
        <table className="table">
          <thead><tr><th>Gudang</th><th>SKU</th><th>Produk</th><th className="num">Qty</th><th><span className="sr-only">Sudah diambil</span></th></tr></thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.warehouse + l.sku}>
                <td className="whitespace-nowrap">{l.warehouse}</td><td className="code whitespace-nowrap">{l.sku}</td><td>{l.name}<div className="text-xs text-muted">{l.orders.size} pesanan</div></td>
                <td className="num text-lg font-bold">{l.qty}</td><td className="w-10"><div aria-hidden className="size-5 rounded-[3px] border-2 border-border-strong" /></td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="no-print">
        <PageHeader
          title="Label pengiriman"
          subtitle="Label versi ERP. Di mode live, gunakan juga label resmi (AWB) dari marketplace bila diwajibkan kurir."
          back={{ href: "/orders", label: "Kembali ke pesanan" }}
          actions={orders.length > 0 && <PrintButton />}
        />
      </div>
      {orders.length === 0 && <NothingSelected icon={<Tag aria-hidden />} what="Cetak label" />}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2">
        {orders.map((o) => {
          const ch = orderChannel(db, o);
          return (
            <div key={o.id} className="break-inside-avoid rounded-md border-2 border-dashed border-border-strong bg-white p-4 text-sm text-black">
              <div className="flex items-center justify-between border-b border-black/30 pb-2">
                <span className="font-bold">{o.courier}</span>
                <span className="text-xs">{ch ? ORDER_CHANNEL_LABEL[ch] : ""}</span>
              </div>
              <div className="my-2 text-center">
                <Barcode value={o.trackingNo ?? o.externalOrderId} />
                <div className="font-mono text-xs">{o.trackingNo ?? "(resi belum tersedia)"}</div>
              </div>
              <div className="grid grid-cols-2 gap-2 border-y border-black/30 py-2 text-xs">
                <div><div className="text-black/60">Penerima</div><div className="font-semibold">{o.buyerName}</div><div>{o.buyerCity}</div></div>
                <div><div className="text-black/60">Pengirim</div><div className="font-semibold">{sellerName(db, o)}</div><div>{db.warehouses.find((w) => w.id === o.warehouseId)?.city}</div></div>
              </div>
              <div className="pt-2 text-xs">
                <div className="mb-1 text-black/60">No. pesanan: <span className="font-mono">{o.externalOrderId}</span></div>
                {o.items.map((i, k) => <div key={k}>{i.sku ?? i.name} × {i.qty}</div>)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function NothingSelected({ icon, what }: { icon: React.ReactNode; what: string }) {
  return (
    <div className="card">
      <Empty
        icon={icon}
        title="Belum ada pesanan dipilih"
        action={
          <Link href="/orders" className="btn">
            Pilih di halaman Pesanan
          </Link>
        }
      >
        Centang pesanan di halaman Pesanan, lalu pilih {what} di bar aksi bawah.
      </Empty>
    </div>
  );
}

/** Decorative barcode (deterministic stripes from the value). Not a scannable Code128. */
function Barcode({ value }: { value: string }) {
  const bars: number[] = [];
  for (const ch of value) { const c = ch.charCodeAt(0); bars.push((c % 3) + 1, ((c >> 2) % 2) + 1); }
  let x = 0;
  return (
    <svg aria-hidden viewBox={`0 0 ${bars.reduce((a, b) => a + b + 1, 0)} 30`} className="mx-auto h-12 w-full max-w-xs" preserveAspectRatio="none">
      {bars.map((w, i) => { const r = i % 2 === 0 ? <rect key={i} x={x} width={w} height={30} fill="#000" /> : null; x += w + 1; return r; })}
    </svg>
  );
}
