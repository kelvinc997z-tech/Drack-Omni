import Link from "next/link";
import { setDropshipQtyAction } from "@/app/stock-pro-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PoStatusBadge } from "@/components/inventory/badges";
import { DropshipOrders } from "@/components/inventory/dropship-panel";
import { HowItWorks } from "@/components/how-it-works";
import { Stepper } from "@/components/stepper";
import { Card, Empty, PageHeader, ProductCell, Stat, StatRow } from "@/components/ui";
import { getDB } from "@/lib/data";
import { dateTime, number } from "@/lib/format";
import { dropshipOrders } from "@/lib/inventory/dropship";

const STEPS = [
  { label: "Pesanan dibayar", hint: "Baris dropship tidak memesan stok gudang; masuk ke PO dropship draft pemasoknya." },
  { label: "Pesan ke pemasok", hint: "Buka PO draft, kirim lewat WhatsApp atau email, lalu tekan Pesan ke pemasok." },
  { label: "Pemasok mengirim", hint: "Pemasok mengirim langsung ke pembeli memakai data pesanan." },
  { label: "Catat resi", hint: "Isi no. resi dari pemasok per pesanan. Hutang pemasok mengikuti barang yang sudah dikirim." },
];

export default async function DropshipPage() {
  const db = await getDB();
  const products = db.products.filter((p) => p.dropship);
  const pos = (db.purchaseOrders ?? []).filter((p) => p.dropship && p.status !== "cancelled").sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const open = pos.filter((p) => p.status !== "received");
  const waiting = open.flatMap((p) => dropshipOrders(db, p).filter((o) => !o.shipment && o.order && o.order.status !== "cancelled"));
  const drafts = open.filter((p) => p.status === "draft");
  const supplierName = (id: string) => db.suppliers?.find((s) => s.id === id)?.name ?? "Pemasok dihapus";
  const current = waiting.length === 0 ? 0 : drafts.some((p) => p.lines.length) ? 1 : 3;

  return (
    <>
      <PageHeader title="Dropship" subtitle="Produk yang dikirim langsung oleh pemasok ke pembeli. Stok gudang tidak dipakai; stok di marketplace memakai angka dari pemasok." />
      <Card className="mb-4 p-4 md:p-5">
        <Stepper steps={STEPS} current={current} label="Alur dropship" />
        <HowItWorks
          className="mt-3"
          items={[
            "Tandai produk sebagai dropship di halaman produk dan pilih pemasoknya.",
            "Pesanan campuran tetap jalan biasa: barang milik sendiri dipesan dan dikirim dari gudang, barang dropship masuk PO pemasok.",
            "Setiap pesanan mengurangi stok dropship yang dikirim ke marketplace; pesanan batal mengembalikannya.",
            "PO dropship tidak bisa diterima ke gudang. Mencatat resi menandai barangnya sudah dikirim pemasok.",
          ]}
        />
      </Card>
      <StatRow>
        <Stat label="Produk dropship" value={number(products.length)} />
        <Stat label="Pesanan menunggu dikirim" value={number(waiting.length)} tone={waiting.length ? "warn" : "good"} hint={waiting.length ? "Pesan ke pemasok atau catat resi" : "Tidak ada"} />
        <Stat label="PO dropship draft" value={number(drafts.length)} hint={drafts.length ? "Belum dipesan ke pemasok" : undefined} />
      </StatRow>

      <Card className="mt-4" title="Produk dropship" description="Angka ini yang dikirim ke marketplace. Perbarui saat pemasok memberi info stok terbaru.">
        {products.length === 0 ? (
          <Empty title="Belum ada produk dropship" action={<Link href="/products" className="btn">Buka produk</Link>}>
            Buka produk, lalu nyalakan &ldquo;Dropship dari pemasok&rdquo; di bagian Dropship.
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Produk</th><th>Pemasok</th><th>Sumber angka</th><th>Diperbarui</th><th className="num">Stok untuk marketplace</th></tr></thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.sku}>
                    <td className="min-w-48"><ProductCell name={p.name} sku={p.sku} href={`/products/${encodeURIComponent(p.sku)}`} thumb={false} /></td>
                    <td className="text-xs">{supplierName(p.dropship!.supplierId)}</td>
                    <td className="text-xs">{p.dropship!.source === "supplier" ? "Info stok pemasok" : "Angka sendiri"}</td>
                    <td className="text-xs whitespace-nowrap text-muted">{dateTime(p.dropship!.updatedAt)}</td>
                    <td className="num">
                      <ActionForm action={setDropshipQtyAction} className="flex items-center justify-end gap-2">
                        <input type="hidden" name="sku" value={p.sku} />
                        <input type="hidden" name="source" value={p.dropship!.source} />
                        <label className="sr-only" htmlFor={`dq-${p.sku}`}>Stok dropship {p.sku}</label>
                        <input id={`dq-${p.sku}`} name="qty" type="number" inputMode="numeric" min={0} defaultValue={p.dropship!.qty} className="input w-24 text-right tabular-nums" />
                        <SubmitButton className="btn btn-sm">Simpan</SubmitButton>
                      </ActionForm>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {open.length === 0 ? (
        <Card className="mt-4" title="PO dropship">
          <Empty title="Tidak ada PO dropship yang terbuka">PO dibuat otomatis saat pesanan berisi produk dropship dibayar.</Empty>
        </Card>
      ) : (
        open.map((po) => <DropshipOrders key={po.id} db={db} po={po} canRecord linkToPo className="mt-4" />)
      )}

      {pos.some((p) => p.status === "received") && (
        <Card className="mt-4" title="PO dropship selesai">
          <ul className="divide-y divide-border">
            {pos.filter((p) => p.status === "received").map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm md:px-5">
                <span><Link href={`/purchasing/${p.id}`} className="code text-primary hover:underline">{p.number}</Link> · {supplierName(p.supplierId)} · {number(p.dropship!.orderIds.length)} pesanan</span>
                <PoStatusBadge status={p.status} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
