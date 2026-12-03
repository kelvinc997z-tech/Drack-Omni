import { ArrowLeftRight, Boxes, Warehouse, ClipboardCheck, Coins, History, MapPin, PackageOpen, RefreshCw, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { adjustStockAction, syncAllStockAction, transferStockAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Empty, PageHeader, ProductCell, Stat, StatRow } from "@/components/ui";
import { getDB } from "@/lib/data";
import { pushQty, stockOf } from "@/lib/erp";
import { dateTime, number, rupiah } from "@/lib/format";
import { binOf } from "@/lib/inventory/bins";

const REASON: Record<string, string> = { initial: "Stok awal", adjust_in: "Barang masuk", adjust_out: "Barang keluar", opname: "Stock opname", order_shipped: "Pesanan dikirim", transfer: "Transfer", purchase_in: "Terima PO", return: "Retur", landed_cost: "Biaya tambahan (HPP)", production: "Produksi" };

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ sku?: string }> }) {
  const { sku: focus = "" } = await searchParams;
  const db = await getDB();
  // Bundles have no stock of their own (availability follows their components); list physical SKUs only.
  const products = db.products.filter((p) => !p.bundle?.length);
  const totals = products.reduce(
    (a, p) => { const s = stockOf(db, p.sku); return { units: a.units + s.onHand, value: a.value + s.onHand * p.cost, reserved: a.reserved + s.reserved }; },
    { units: 0, value: 0, reserved: 0 },
  );
  const outOfSync = db.listings.filter((l) => l.sku && l.status === "active" && l.stock !== pushQty(db, l.sku)).length;
  const movements = db.movements.slice(-30).reverse();
  const threshold = db.settings.lowStockThreshold;
  const tracked = products.filter((p) => p.trackLots);

  return (
    <>
      <PageHeader
        title="Stok & Gudang"
        subtitle={`Stok yang dikirim ke marketplace = ${db.settings.stockPushPercent}% × (stok fisik − dipesan), dijumlah dari semua gudang`}
        actions={
          <>
          <Link href="/stocktake" className="btn"><ClipboardCheck aria-hidden className="size-4" />Stock opname</Link>
          <Link href="/inventory/bins" className="btn"><MapPin aria-hidden className="size-4" />Lokasi rak</Link>
          <ActionForm action={syncAllStockAction}>
            <SubmitButton icon={<RefreshCw aria-hidden className="size-4" />}>Sinkron stok ke semua toko</SubmitButton>
          </ActionForm>
          </>
        }
      />
      <StatRow>
        <Stat icon={<Boxes />} label="Total unit di gudang" value={number(totals.units)} />
        <Stat icon={<Coins />} label="Nilai persediaan (HPP)" value={rupiah(totals.value)} />
        <Stat icon={<PackageOpen />} label="Unit dipesan (belum dikirim)" value={number(totals.reserved)} />
        <Stat icon={<RefreshCw />} label="Listing belum sinkron" value={number(outOfSync)} tone={outOfSync ? "warn" : "good"} hint={outOfSync ? "Tekan Sinkron stok untuk memperbarui" : "Semua listing sesuai"} />
      </StatRow>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-3">
        <Card icon={<Warehouse />} title="Stok per SKU" description={`Angka per gudang: fisik / dipesan. Merah = habis, kuning = di bawah ${threshold}.`} className="xl:col-span-2">
          {products.length === 0 ? (
            <Empty title="Belum ada produk">Tambahkan produk di halaman Produk untuk mulai mencatat stok.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-hover">
                <thead>
                  <tr>
                    <th>Produk</th>
                    {db.warehouses.map((w) => (
                      <th key={w.id} className="num">
                        {w.name}
                        <span className="block text-[12px] font-normal">fisik / dipesan</span>
                      </th>
                    ))}
                    <th className="num">Tersedia</th>
                    <th className="num">Ke toko</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => {
                    const s = stockOf(db, p.sku);
                    const focused = focus === p.sku;
                    return (
                      <tr key={p.sku} className={focused ? "[&>td]:bg-primary-soft/70" : ""} aria-current={focused ? "true" : undefined}>
                        <td className="min-w-48"><ProductCell name={p.name} sku={p.sku} href={`/products/${encodeURIComponent(p.sku)}`} /></td>
                        {db.warehouses.map((w) => {
                          const r = db.stock.find((x) => x.sku === p.sku && x.warehouseId === w.id);
                          return (
                            <td key={w.id} className="num">
                              {number(r?.onHand ?? 0)} <span className="text-muted">/ {number(r?.reserved ?? 0)}</span>
                              {binOf(db, p.sku, w.id) && <span className="code block text-[12px] text-muted">Rak {binOf(db, p.sku, w.id)}</span>}
                            </td>
                          );
                        })}
                        <td className="num">
                          {s.available === 0 ? (
                            <span className="tag bg-danger-soft text-danger">Habis</span>
                          ) : (
                            <span className={`font-semibold ${s.available <= threshold ? "text-warning" : ""}`}>{number(s.available)}</span>
                          )}
                        </td>
                        <td className="num">{number(pushQty(db, p.sku))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="min-w-0 space-y-4">
          <Card icon={<SlidersHorizontal />} title="Penyesuaian stok" description="Barang masuk, keluar, atau hasil stock opname">
            <ActionForm action={adjustStockAction} inlineError className="space-y-3 p-4 md:p-5">
              <div>
                <label htmlFor="adj-sku" className="label">Produk</label>
                <select id="adj-sku" name="sku" defaultValue={focus} required className="input w-full">
                  {products.map((p) => <option key={p.sku} value={p.sku}>{p.sku}: {p.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="adj-wh" className="label">Gudang</label>
                  <select id="adj-wh" name="warehouseId" className="input w-full">{db.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
                </div>
                <div>
                  <label htmlFor="adj-mode" className="label">Jenis</label>
                  <select id="adj-mode" name="mode" className="input w-full">
                    <option value="in">Barang masuk (+)</option>
                    <option value="out">Barang keluar (−)</option>
                    <option value="set">Stock opname (=)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="adj-qty" className="label">Jumlah</label>
                  <input id="adj-qty" name="qty" type="number" inputMode="numeric" min={0} required className="input w-full" />
                </div>
                <div>
                  <label htmlFor="adj-note" className="label">Catatan <span className="font-normal text-muted">(opsional)</span></label>
                  <input id="adj-note" name="note" className="input w-full" placeholder="PO-0012, rusak, dll." />
                </div>
              </div>
              {tracked.length > 0 && (
                <fieldset className="grid grid-cols-2 gap-3 rounded-md border border-border p-3">
                  <legend className="px-1 text-xs font-semibold text-muted">Produk berbatch ({tracked.length} SKU)</legend>
                  <div>
                    <label htmlFor="adj-lot" className="label">No. lot</label>
                    <input id="adj-lot" name="lotNo" autoComplete="off" className="input w-full font-mono uppercase" placeholder="Kosong: lot MANUAL" />
                  </div>
                  <div>
                    <label htmlFor="adj-exp" className="label">Kedaluwarsa</label>
                    <input id="adj-exp" name="expiry" type="date" className="input w-full" />
                  </div>
                  <p className="hint col-span-2">Untuk SKU yang dilacak per batch saja. Barang keluar tanpa lot diambil FEFO.</p>
                </fieldset>
              )}
              <SubmitButton className="btn-primary w-full">Simpan & sinkronkan</SubmitButton>
            </ActionForm>
          </Card>
          <Card icon={<ArrowLeftRight />} title="Transfer antar gudang">
            <ActionForm action={transferStockAction} inlineError className="space-y-3 p-4 md:p-5">
              <div>
                <label htmlFor="tr-sku" className="label">Produk</label>
                <select id="tr-sku" name="sku" defaultValue={focus} className="input w-full">{products.map((p) => <option key={p.sku} value={p.sku}>{p.sku}: {p.name}</option>)}</select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tr-from" className="label">Dari</label>
                  <select id="tr-from" name="from" className="input w-full">{db.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
                </div>
                <div>
                  <label htmlFor="tr-to" className="label">Ke</label>
                  <select id="tr-to" name="to" defaultValue={db.warehouses[1]?.id} className="input w-full">{db.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
                </div>
              </div>
              <div>
                <label htmlFor="tr-qty" className="label">Jumlah</label>
                <input id="tr-qty" name="qty" type="number" inputMode="numeric" min={1} required placeholder="Qty" className="input w-full" />
              </div>
              {tracked.length > 0 && (
                <div>
                  <label htmlFor="tr-lot" className="label">No. lot <span className="font-normal text-muted">(produk berbatch, opsional)</span></label>
                  <input id="tr-lot" name="lotNo" autoComplete="off" className="input w-full font-mono uppercase" placeholder="Kosong: FEFO" />
                </div>
              )}
              <SubmitButton className="btn w-full">Transfer</SubmitButton>
            </ActionForm>
          </Card>
        </div>
      </div>

      <Card icon={<History />} title="Mutasi stok terakhir" description="30 perubahan terbaru dari semua gudang" className="mt-4">
        {movements.length === 0 ? (
          <Empty title="Belum ada mutasi">Setiap penyesuaian, transfer, dan pesanan terkirim akan tercatat di sini.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Waktu</th><th>SKU</th><th>Gudang</th><th>Jenis</th><th>Catatan</th><th className="num">Perubahan</th></tr></thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="text-xs whitespace-nowrap text-muted">{dateTime(m.at)}</td>
                    <td className="code whitespace-nowrap">{m.sku}</td>
                    <td className="text-xs whitespace-nowrap">{db.warehouses.find((w) => w.id === m.warehouseId)?.name}</td>
                    <td className="text-xs whitespace-nowrap">{REASON[m.reason] ?? m.reason}</td>
                    <td className="text-xs text-muted">{m.note}</td>
                    <td className={`num font-semibold ${m.delta > 0 ? "text-success" : m.delta < 0 ? "text-danger" : "text-muted"}`}>{m.delta > 0 ? "+" : m.delta < 0 ? "−" : ""}{number(Math.abs(m.delta))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
