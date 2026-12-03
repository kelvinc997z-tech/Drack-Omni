import Link from "next/link";
import { markLotExpiredAction, writeOffLotAction } from "@/app/stock-pro-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ExpiryText, LotStateTag } from "@/components/inventory/lot-bits";
import { HowItWorks } from "@/components/how-it-works";
import { Card, Empty, PageHeader, ProductCell, Stat, StatRow } from "@/components/ui";
import { getAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { number, rupiah } from "@/lib/format";
import { EXPIRY_WINDOWS, expiryReport, fefoSort, isExpired, listLots, today } from "@/lib/inventory/lots";

export default async function LotsPage({ searchParams }: { searchParams: Promise<{ hari?: string }> }) {
  const sp = await searchParams;
  const windowDays = (EXPIRY_WINDOWS as readonly number[]).includes(Number(sp.hari)) ? Number(sp.hari) : 30;
  const db = await getDB();
  const canAdjust = can((await getAccess())?.role, "inventory.adjust");
  const day = today();
  const tracked = db.products.filter((p) => p.trackLots);
  const rows = expiryReport(db, windowDays, day);
  const expired = rows.filter((r) => r.state === "expired");
  const expiring = rows.filter((r) => r.state === "expiring");
  const counts = Object.fromEntries(EXPIRY_WINDOWS.map((w) => [w, expiryReport(db, w, day).filter((r) => r.state === "expiring").length]));
  const whName = (id: string) => db.warehouses.find((w) => w.id === id)?.name ?? id;

  return (
    <>
      <PageHeader
        title="Batch & kedaluwarsa"
        subtitle="Lot yang sudah atau segera kedaluwarsa, untuk produk yang dilacak per batch. Lot kedaluwarsa tidak dijual: stoknya tidak dikirim ke marketplace."
      />
      <StatRow>
        <Stat label="Lot kedaluwarsa" value={number(expired.length)} tone={expired.length ? "danger" : "good"} hint={expired.length ? `${number(expired.reduce((a, r) => a + r.qty, 0))} unit, ${rupiah(expired.reduce((a, r) => a + r.value, 0))} HPP` : "Tidak ada"} />
        <Stat label={`Kedaluwarsa ≤ ${windowDays} hari`} value={number(expiring.length)} tone={expiring.length ? "warn" : "default"} hint={expiring.length ? `${number(expiring.reduce((a, r) => a + r.qty, 0))} unit` : "Tidak ada"} />
        <Stat label="Produk dilacak" value={number(tracked.length)} hint="Atur di halaman produk" />
        <Stat label="Lot dengan stok" value={number(listLots(db).filter((l) => l.qty > 0).length)} />
      </StatRow>

      <Card
        className="mt-4"
        title="Perlu perhatian"
        description="Urut: kedaluwarsa dulu, lalu tanggal terdekat. Pengambilan barang memakai FEFO, jadi lot terdekat keluar lebih dulu."
        actions={
          <ul className="seg" aria-label="Rentang hari">
            {EXPIRY_WINDOWS.map((w) => (
              <li key={w}>
                <Link href={`/lots?hari=${w}`} aria-current={w === windowDays ? "page" : undefined} className="seg-item">
                  {w} hari <span className="seg-count">{number(counts[w])}</span>
                </Link>
              </li>
            ))}
          </ul>
        }
      >
        <div className="px-4 pt-3 md:px-5">
          <HowItWorks
            items={[
              "Lot kedaluwarsa bila tanggalnya sudah lewat, atau ditandai manual (misalnya ditarik pemasok atau rusak).",
              "Stok lot kedaluwarsa tetap tercatat di gudang, tapi tidak dihitung sebagai stok tersedia dan tidak dikirim ke Shopee, TikTok Shop, atau Tokopedia.",
              "Buang mengurangi stok lot itu dan mencatat mutasi \"Barang keluar\". Retur ke pemasok dicatat dengan cara yang sama.",
              "Pesanan mengambil lot dengan tanggal terdekat (FEFO). Lot yang diambil tercatat di pesanan.",
            ]}
          />
        </div>
        {tracked.length === 0 ? (
          <Empty title="Belum ada produk yang dilacak per batch" action={<Link href="/products" className="btn">Buka produk</Link>}>
            Nyalakan &ldquo;Lacak batch &amp; kedaluwarsa&rdquo; di halaman produk (kosmetik, makanan, obat). Setelah itu penerimaan barang meminta nomor lot dan tanggal kedaluwarsa.
          </Empty>
        ) : rows.length === 0 ? (
          <Empty title={`Tidak ada lot yang kedaluwarsa dalam ${windowDays} hari`}>Semua lot masih aman untuk rentang ini. Coba rentang yang lebih panjang.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>Produk</th><th>Lot</th><th>Gudang</th><th>Kedaluwarsa</th><th>Status</th><th className="num">Unit</th><th className="num">Nilai HPP (Rp)</th>{canAdjust && <th><span className="sr-only">Tindakan</span></th>}</tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.sku}|${r.warehouseId}|${r.lotNo}`}>
                    <td className="min-w-48"><ProductCell name={r.name} sku={r.sku} href={`/products/${encodeURIComponent(r.sku)}`} thumb={false} /></td>
                    <td className="code whitespace-nowrap">{r.lotNo}</td>
                    <td className="text-xs whitespace-nowrap">{r.warehouseName}</td>
                    <td><ExpiryText lot={r} day={day} /></td>
                    <td><LotStateTag lot={r} day={day} windowDays={windowDays} /></td>
                    <td className="num font-semibold">{number(r.qty)}</td>
                    <td className="num">{number(r.value)}</td>
                    {canAdjust && (
                      <td className="min-w-56">
                        <div className="flex flex-wrap items-end justify-end gap-2">
                          {r.state === "expired" ? (
                            <ActionForm action={writeOffLotAction} className="flex items-end gap-2" confirm={`Keluarkan unit lot ${r.lotNo} dari stok?`}>
                              <input type="hidden" name="sku" value={r.sku} />
                              <input type="hidden" name="warehouseId" value={r.warehouseId} />
                              <input type="hidden" name="lotNo" value={r.lotNo} />
                              <label className="sr-only" htmlFor={`wo-${r.sku}-${r.warehouseId}-${r.lotNo}`}>Jumlah dibuang lot {r.lotNo}</label>
                              <input id={`wo-${r.sku}-${r.warehouseId}-${r.lotNo}`} name="qty" type="number" inputMode="numeric" min={1} max={r.qty} defaultValue={r.qty} className="input w-20 text-right tabular-nums" />
                              <SubmitButton className="btn btn-sm">Buang</SubmitButton>
                            </ActionForm>
                          ) : null}
                          {(r.state !== "expired" || r.expiredAt) && (
                            <ActionForm action={markLotExpiredAction}>
                              <input type="hidden" name="sku" value={r.sku} />
                              <input type="hidden" name="warehouseId" value={r.warehouseId} />
                              <input type="hidden" name="lotNo" value={r.lotNo} />
                              <input type="hidden" name="on" value={r.expiredAt ? "0" : "1"} />
                              <SubmitButton className="btn-ghost btn-sm">{r.expiredAt ? "Cabut tanda" : "Tandai kedaluwarsa"}</SubmitButton>
                            </ActionForm>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {tracked.length > 0 && (
        <Card className="mt-4" title="Semua lot per produk" description="Urutan FEFO per gudang: baris teratas diambil lebih dulu.">
          <div className="divide-y divide-border">
            {tracked.map((p) => {
              const lots = fefoSort(listLots(db).filter((l) => l.sku === p.sku && l.qty > 0));
              return (
                <section key={p.sku} aria-label={`Lot ${p.sku}`} className="px-4 py-3 md:px-5">
                  <h3 className="text-sm font-semibold"><Link href={`/products/${encodeURIComponent(p.sku)}`} className="hover:text-primary hover:underline">{p.name}</Link> <span className="code font-normal text-muted">{p.sku}</span></h3>
                  {lots.length === 0 ? (
                    <p className="mt-1 text-sm text-muted">Belum ada stok berlot. Terima barang dari PO untuk membuat lot pertama.</p>
                  ) : (
                    <div className="mt-2 overflow-x-auto">
                      <table className="table table-flush">
                        <thead><tr><th>Gudang</th><th>Lot</th><th>Kedaluwarsa</th><th className="num">Unit</th></tr></thead>
                        <tbody>
                          {lots.map((l) => (
                            <tr key={`${l.warehouseId}|${l.lotNo}`}>
                              <td className="text-xs whitespace-nowrap">{whName(l.warehouseId)}</td>
                              <td><span className="code">{l.lotNo}</span> {isExpired(l, day) && <span className="tag ml-1 bg-danger-soft text-danger">Tidak dijual</span>}</td>
                              <td><ExpiryText lot={l} day={day} /></td>
                              <td className="num">{number(l.qty)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </Card>
      )}
    </>
  );
}
