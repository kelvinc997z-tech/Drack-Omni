import Link from "next/link";
import { createProductionAction, deleteBomAction, saveBomAction } from "@/app/stock-pro-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { HowItWorks } from "@/components/how-it-works";
import { Card, Empty, PageHeader, ProductCell, Stat, StatRow } from "@/components/ui";
import { getDB } from "@/lib/data";
import { dateTime, number, rupiah } from "@/lib/format";
import { bomAvailability, bomUnitCost, listBoms, listProductions } from "@/lib/inventory/production";

const STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-surface-3 text-neutral-strong" },
  done: { label: "Selesai", cls: "bg-success-soft text-success" },
  cancelled: { label: "Dibatalkan", cls: "bg-danger-soft text-danger" },
};

export default async function ProductionPage({ searchParams }: { searchParams: Promise<{ sku?: string }> }) {
  const { sku: focus } = await searchParams;
  const db = await getDB();
  const boms = listBoms(db);
  const runs = [...listProductions(db)].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const physical = db.products.filter((p) => !p.bundle?.length && !p.dropship);
  const editing = boms.find((b) => b.sku === focus);
  const name = (sku: string) => db.products.find((p) => p.sku === sku)?.name ?? sku;
  const wh = db.settings.defaultWarehouseId;
  const rows = [...(editing?.components ?? []), ...Array.from({ length: Math.max(0, 5 - (editing?.components.length ?? 0)) }, () => ({ sku: "", qty: 1 }))];
  const done = runs.filter((r) => r.status === "done");

  return (
    <>
      <PageHeader title="Produksi" subtitle="Rakit produk dari bahan (resep/BoM). Bahan berkurang, produk jadi bertambah sebagai stok fisik, HPP-nya dari HPP bahan ditambah biaya rakit." />
      <HowItWorks
        title="Beda produksi dan bundle"
        className="mb-4"
        items={[
          "Bundle: dijual bersama. Stok bundle dihitung dari stok komponen setiap kali terjual; tidak ada barang jadi di rak.",
          "Produksi: barang dirakit sekali (misalnya gift box). Bahan dikurangi saat produksi selesai, produk jadi punya stok sendiri di gudang.",
          "HPP per unit hasil = jumlah HPP bahan × jumlahnya + biaya tambahan (kemasan, upah). HPP produk jadi dirata-rata dengan stok yang sudah ada.",
          "Bahan berbatch diambil dengan FEFO; produk jadi berbatch meminta no. lot dan tanggal kedaluwarsa saat selesai.",
        ]}
      />
      <StatRow>
        <Stat label="Resep" value={number(boms.length)} />
        <Stat label="Order draft" value={number(runs.filter((r) => r.status === "draft").length)} />
        <Stat label="Unit diproduksi" value={number(done.reduce((a, r) => a + r.qty, 0))} hint={done.length ? `${number(done.length)} produksi selesai` : "Belum ada"} />
      </StatRow>

      <Card className="mt-4" title="Resep (BoM)" description={`Bisa dibuat = bahan tersedia di ${db.warehouses.find((w) => w.id === wh)?.name ?? "gudang utama"} ÷ kebutuhan per unit, yang terkecil.`}>
        {boms.length === 0 ? (
          <Empty title="Belum ada resep">Buat resep di formulir di bawah: pilih produk jadi dan bahannya.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Produk jadi</th><th>Bahan per unit</th><th className="num">HPP per unit (Rp)</th><th className="num">Bisa dibuat</th><th>Produksi</th></tr></thead>
              <tbody>
                {boms.map((b) => {
                  const avail = bomAvailability(db, b, wh);
                  const limiting = avail.lines.filter((l) => l.makes === avail.maxProducible).map((l) => l.sku);
                  return (
                    <tr key={b.id}>
                      <td className="min-w-48">
                        <ProductCell name={name(b.sku)} sku={b.sku} href={`/products/${encodeURIComponent(b.sku)}`} thumb={false} />
                        <Link href={`/production?sku=${encodeURIComponent(b.sku)}#resep`} className="mt-1 inline-flex min-h-11 items-center text-xs text-primary hover:underline md:min-h-6">Ubah resep</Link>
                      </td>
                      <td className="text-xs">
                        {b.components.map((c) => <div key={c.sku}><span className="code">{c.sku}</span> × {number(c.qty)} <span className={limiting.includes(c.sku) ? "text-warning" : "text-muted"}>(ada {number(avail.lines.find((l) => l.sku === c.sku)!.available)})</span></div>)}
                        {b.extraCost > 0 && <div className="text-muted">+ biaya {rupiah(b.extraCost)}</div>}
                      </td>
                      <td className="num">{number(bomUnitCost(db, b))}</td>
                      <td className={`num font-semibold ${avail.maxProducible === 0 ? "text-danger" : ""}`}>{number(avail.maxProducible)}</td>
                      <td className="min-w-64">
                        <ActionForm action={createProductionAction} inlineError className="flex flex-wrap items-end gap-2">
                          <input type="hidden" name="bomId" value={b.id} />
                          <div>
                            <label htmlFor={`mq-${b.id}`} className="label">Jumlah</label>
                            <input id={`mq-${b.id}`} name="qty" type="number" inputMode="numeric" min={1} defaultValue={Math.max(1, Math.min(10, avail.maxProducible))} className="input w-20 text-right tabular-nums" />
                          </div>
                          <div>
                            <label htmlFor={`mw-${b.id}`} className="label">Gudang</label>
                            <select id={`mw-${b.id}`} name="warehouseId" defaultValue={wh} className="input w-36">{db.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
                          </div>
                          <SubmitButton className="btn btn-sm">Buat order</SubmitButton>
                        </ActionForm>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-4" title="Order produksi">
        {runs.length === 0 ? (
          <Empty title="Belum ada order produksi">Buat order dari tabel resep di atas.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-hover">
              <thead><tr><th>No.</th><th>Produk</th><th>Gudang</th><th>Dibuat</th><th>Status</th><th className="num">Jumlah</th><th className="num">HPP/unit (Rp)</th></tr></thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td><Link href={`/production/${r.id}`} className="code text-primary hover:underline">{r.number}</Link></td>
                    <td className="min-w-40 text-sm">{name(r.sku)}<div className="code text-xs text-muted">{r.sku}</div></td>
                    <td className="text-xs">{db.warehouses.find((w) => w.id === r.warehouseId)?.name}</td>
                    <td className="text-xs whitespace-nowrap text-muted">{dateTime(r.createdAt)}<div>{r.createdBy}</div></td>
                    <td><span className={`tag ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span></td>
                    <td className="num">{number(r.qty)}</td>
                    <td className="num">{r.unitCost !== undefined ? number(r.unitCost) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card id="resep" className="mt-4" title={editing ? `Ubah resep ${editing.sku}` : "Buat atau ganti resep"} description="Satu resep per produk jadi. Menyimpan resep untuk produk yang sudah punya resep akan menggantinya.">
        <ActionForm action={saveBomAction} inlineError className="space-y-3 p-4 md:p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="b-sku" className="label">Produk jadi</label>
              <select id="b-sku" name="sku" defaultValue={editing?.sku ?? focus ?? ""} required className="input w-full">
                <option value="" disabled>Pilih produk</option>
                {physical.map((p) => <option key={p.sku} value={p.sku}>{p.sku}: {p.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="b-extra" className="label">Biaya tambahan per unit (Rp)</label>
              <input id="b-extra" name="extraCost" inputMode="numeric" defaultValue={editing?.extraCost ?? 0} className="input w-full tabular-nums" />
            </div>
          </div>
          <table className="table table-flush">
            <thead><tr><th>Bahan</th><th className="num">Per unit</th></tr></thead>
            <tbody>
              {rows.map((c, i) => (
                <tr key={i}>
                  <td>
                    <label className="sr-only" htmlFor={`bc-${i}`}>Bahan {i + 1}</label>
                    <select id={`bc-${i}`} name="compSku" defaultValue={c.sku} className="input w-full">
                      <option value="">Tidak dipakai</option>
                      {physical.map((p) => <option key={p.sku} value={p.sku}>{p.sku}: {p.name}</option>)}
                    </select>
                  </td>
                  <td className="num"><label className="sr-only" htmlFor={`bq-${i}`}>Jumlah bahan {i + 1}</label><input id={`bq-${i}`} name="compQty" type="number" inputMode="numeric" min={1} defaultValue={c.qty} className="input w-20 text-right tabular-nums" /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div>
            <label htmlFor="b-note" className="label">Catatan <span className="font-normal text-muted">(opsional)</span></label>
            <input id="b-note" name="note" defaultValue={editing?.note ?? ""} maxLength={200} className="input w-full" placeholder="Kemasan, kartu ucapan" />
          </div>
          <div className="flex flex-wrap gap-2">
            <SubmitButton className="btn">Simpan resep</SubmitButton>
          </div>
        </ActionForm>
        {editing && (
          <ActionForm action={deleteBomAction} confirm={`Hapus resep ${editing.sku}?`} className="border-t border-border p-4 md:p-5">
            <input type="hidden" name="id" value={editing.id} />
            <SubmitButton className="btn-danger">Hapus resep</SubmitButton>
          </ActionForm>
        )}
      </Card>
    </>
  );
}
