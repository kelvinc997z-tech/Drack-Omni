import { Ban, PackagePlus, Plus, Save, Send } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addPoLineAction, poStatusAction, receivePoAction, saveDraftAction } from "@/app/inventory-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PoStatusBadge } from "@/components/inventory/badges";
import { Card, Empty, PageHeader, ProductCell, Stat } from "@/components/ui";
import { getDB } from "@/lib/data";
import { dateOnly, dateTime, number, rupiah } from "@/lib/format";
import { poTotal, remainingOf } from "@/lib/inventory/purchasing";
import { list } from "@/lib/inventory/store";

export default async function PurchaseOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDB();
  const po = list(db, "purchaseOrders").find((p) => p.id === id);
  if (!po) notFound();
  const suppliers = list(db, "suppliers");
  const supplier = suppliers.find((s) => s.id === po.supplierId);
  const product = (sku: string) => db.products.find((p) => p.sku === sku);
  const whName = (w: string) => db.warehouses.find((x) => x.id === w)?.name ?? w;
  const draft = po.status === "draft";
  const receivable = po.status === "ordered" || po.status === "partial";
  const physical = db.products.filter((p) => !p.bundle?.length);
  const preferred = new Set(supplier?.skus ?? []);
  const ordered = [...physical.filter((p) => preferred.has(p.sku)), ...physical.filter((p) => !preferred.has(p.sku))];
  const totalQty = po.lines.reduce((a, l) => a + l.qty, 0);
  const received = po.lines.reduce((a, l) => a + l.receivedQty, 0);

  return (
    <>
      <PageHeader
        title={<span className="font-mono">{po.number}</span>}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><PoStatusBadge status={po.status} />{supplier?.name ?? "Pemasok dihapus"} · ke {whName(po.warehouseId)}</span>}
        back={{ href: "/purchasing", label: "Semua PO" }}
        actions={
          <ActionForm action={poStatusAction} className="flex flex-wrap gap-2" confirm={draft ? undefined : po.status === "partial" ? "Tutup PO ini? Sisa barang tidak akan ditunggu lagi." : "Batalkan PO ini?"}>
            <input type="hidden" name="id" value={po.id} />
            {draft && <SubmitButton name="op" value="place" icon={<Send aria-hidden className="size-4" />}>Pesan ke pemasok</SubmitButton>}
            {(draft || po.status === "ordered") && <SubmitButton name="op" value="cancel" className="btn-ghost" icon={<Ban aria-hidden className="size-4" />}>Batalkan PO</SubmitButton>}
            {po.status === "partial" && <SubmitButton name="op" value="cancel" className="btn" icon={<Ban aria-hidden className="size-4" />}>Tutup PO</SubmitButton>}
          </ActionForm>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total PO" value={rupiah(poTotal(po))} />
        <Stat label="Unit diterima" value={`${number(received)} / ${number(totalQty)}`} tone={po.status === "received" ? "good" : "default"} />
        <Stat label="Dipesan" value={po.orderedAt ? dateOnly(po.orderedAt) : "Belum"} />
        <Stat label="Perkiraan tiba" value={po.expectedAt ? dateOnly(po.expectedAt) : "-"} hint={supplier ? `Lead time ${supplier.leadTimeDays} hari` : undefined} />
      </div>

      {draft ? (
        <div className="mt-4 grid items-start gap-4 xl:grid-cols-3">
          <Card title="Barang & harga beli" description="Ubah jumlah ke 0 untuk menghapus baris. Simpan sebelum memesan." className="xl:col-span-2">
            <ActionForm action={saveDraftAction} inlineError>
              <input type="hidden" name="id" value={po.id} />
              {po.lines.length === 0 ? (
                <Empty icon={<PackagePlus aria-hidden />} title="Belum ada barang">Tambahkan barang dari formulir di samping.</Empty>
              ) : (
                <div className="overflow-x-auto">
                  <table className="table">
                    <thead><tr><th>Produk</th><th className="num">Jumlah</th><th className="num">Harga beli / unit</th><th className="num">Subtotal</th></tr></thead>
                    <tbody>
                      {po.lines.map((l) => (
                        <tr key={l.sku}>
                          <td className="min-w-52"><ProductCell name={product(l.sku)?.name ?? l.sku} sku={l.sku} /></td>
                          <td className="num"><label className="sr-only" htmlFor={`q-${l.sku}`}>Jumlah {l.sku}</label><input id={`q-${l.sku}`} name={`qty:${l.sku}`} type="number" inputMode="numeric" min={0} defaultValue={l.qty} className="input w-24 text-right tabular-nums" /></td>
                          <td className="num"><label className="sr-only" htmlFor={`c-${l.sku}`}>Harga beli {l.sku}</label><input id={`c-${l.sku}`} name={`cost:${l.sku}`} type="number" inputMode="numeric" min={0} defaultValue={l.unitCost} className="input w-32 text-right tabular-nums" /></td>
                          <td className="num">{rupiah(l.qty * l.unitCost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="grid gap-3 border-t border-border p-4 sm:grid-cols-3 md:p-5">
                <div>
                  <label htmlFor="d-sup" className="label">Pemasok</label>
                  <select id="d-sup" name="supplierId" defaultValue={po.supplierId} className="input w-full">{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                </div>
                <div>
                  <label htmlFor="d-wh" className="label">Gudang tujuan</label>
                  <select id="d-wh" name="warehouseId" defaultValue={po.warehouseId} className="input w-full">{db.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
                </div>
                <div>
                  <label htmlFor="d-note" className="label">Catatan</label>
                  <input id="d-note" name="note" defaultValue={po.note} className="input w-full" />
                </div>
                <div className="flex justify-end sm:col-span-3">
                  <SubmitButton className="btn" icon={<Save aria-hidden className="size-4" />}>Simpan draft</SubmitButton>
                </div>
              </div>
            </ActionForm>
          </Card>
          <Card title="Tambah barang" description={supplier?.skus.length ? `SKU langganan ${supplier.name} tampil paling atas.` : undefined}>
            <ActionForm action={addPoLineAction} inlineError className="space-y-3 p-4 md:p-5">
              <input type="hidden" name="id" value={po.id} />
              <div>
                <label htmlFor="l-sku" className="label">Produk</label>
                <select id="l-sku" name="sku" className="input w-full">{ordered.map((p) => <option key={p.sku} value={p.sku}>{p.sku}: {p.name}</option>)}</select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="l-qty" className="label">Jumlah</label>
                  <input id="l-qty" name="qty" type="number" inputMode="numeric" min={1} required className="input w-full" />
                </div>
                <div>
                  <label htmlFor="l-cost" className="label">Harga beli</label>
                  <input id="l-cost" name="unitCost" type="number" inputMode="numeric" min={0} className="input w-full" placeholder="HPP saat ini" />
                </div>
              </div>
              <p className="hint">Harga beli kosong memakai HPP produk saat ini.</p>
              <SubmitButton className="btn w-full" icon={<Plus aria-hidden className="size-4" />}>Tambah ke PO</SubmitButton>
            </ActionForm>
          </Card>
        </div>
      ) : (
        <Card
          title={receivable ? "Terima barang" : "Barang"}
          description={receivable ? "Isi jumlah yang datang. Stok masuk ke gudang yang dipilih dan HPP dihitung ulang (rata-rata tertimbang)." : undefined}
          className="mt-4"
        >
          <ActionForm action={receivePoAction}>
            <input type="hidden" name="id" value={po.id} />
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr><th>Produk</th><th className="num">Dipesan</th><th className="num">Diterima</th><th className="num">Sisa</th><th className="num">Harga beli</th>{receivable && <th className="num">Terima sekarang</th>}</tr>
                </thead>
                <tbody>
                  {po.lines.map((l) => {
                    const rest = remainingOf(l);
                    return (
                      <tr key={l.sku}>
                        <td className="min-w-52"><ProductCell name={product(l.sku)?.name ?? l.sku} sku={l.sku} /></td>
                        <td className="num">{number(l.qty)}</td>
                        <td className="num">{number(l.receivedQty)}</td>
                        <td className={`num ${rest ? "font-semibold" : "text-muted"}`}>{number(rest)}</td>
                        <td className="num">{rupiah(l.unitCost)}</td>
                        {receivable && (
                          <td className="num">
                            <label className="sr-only" htmlFor={`r-${l.sku}`}>Terima {l.sku}</label>
                            <input id={`r-${l.sku}`} name={`rcv:${l.sku}`} type="number" inputMode="numeric" min={0} max={rest} defaultValue={rest} disabled={!rest} className="input w-24 text-right tabular-nums" />
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {receivable && (
              <div className="flex flex-wrap items-end gap-3 border-t border-border p-4 md:p-5">
                <div className="min-w-44 flex-1 sm:flex-none">
                  <label htmlFor="r-wh" className="label">Masuk ke gudang</label>
                  <select id="r-wh" name="warehouseId" defaultValue={po.warehouseId} className="input w-full">{db.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
                </div>
                <div className="min-w-44 flex-1">
                  <label htmlFor="r-note" className="label">Catatan <span className="font-normal text-muted">(opsional)</span></label>
                  <input id="r-note" name="note" className="input w-full" placeholder="No. surat jalan, kondisi barang" />
                </div>
                <SubmitButton icon={<PackagePlus aria-hidden className="size-4" />}>Terima barang</SubmitButton>
              </div>
            )}
          </ActionForm>
        </Card>
      )}

      <Card title="Riwayat penerimaan" className="mt-4">
        {po.receipts.length === 0 ? (
          <Empty title="Belum ada barang diterima">{receivable ? "Catat kedatangan barang lewat formulir di atas." : draft ? "Pesan PO ke pemasok, lalu terima barangnya di sini." : "PO ini ditutup tanpa penerimaan."}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Waktu</th><th>Gudang</th><th>Barang</th><th>Catatan</th><th className="num">Unit</th></tr></thead>
              <tbody>
                {[...po.receipts].reverse().map((r) => (
                  <tr key={r.id}>
                    <td className="text-xs whitespace-nowrap text-muted">{dateTime(r.at)}</td>
                    <td className="text-xs whitespace-nowrap">{whName(r.warehouseId)}</td>
                    <td className="text-xs">{r.lines.map((l) => <div key={l.sku}><span className="code">{l.sku}</span> × {number(l.qty)}</div>)}</td>
                    <td className="text-xs text-muted">{r.note || "-"}</td>
                    <td className="num font-semibold text-success">+{number(r.lines.reduce((a, l) => a + l.qty, 0))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {po.note && <p className="mt-4 text-sm text-muted">Catatan PO: {po.note}</p>}
      {supplier && <p className="mt-2 text-sm text-muted">Kontak pemasok: {[supplier.contact, supplier.phone, supplier.email].filter(Boolean).join(" · ") || "-"} · <Link href="/purchasing/suppliers" className="text-primary hover:underline">Kelola pemasok</Link></p>}
    </>
  );
}
