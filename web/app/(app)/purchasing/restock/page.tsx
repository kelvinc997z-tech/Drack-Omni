import { ClipboardPlus, ListOrdered, PackageCheck, Scale, TrendingUp } from "lucide-react";
import Link from "next/link";
import { poFromSuggestionsAction } from "@/app/inventory-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PriceCompareTable } from "@/components/inventory/price-compare";
import { Card, Empty, PageHeader, ProductCell, Stat, StatRow } from "@/components/ui";
import { getAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { number, rupiah } from "@/lib/format";
import { DEFAULT_LEAD_TIME, restockPlan, RESTOCK_DEFAULTS } from "@/lib/inventory/restock";
import { list } from "@/lib/inventory/store";
import { PRICE_SOURCE_LABEL, priceComparison } from "@/lib/inventory/supplier-prices";

const clamp = (v: string | undefined, def: number, max: number) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : def;
};
const perDay = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

export default async function RestockPage({ searchParams }: { searchParams: Promise<{ cover?: string; safety?: string; all?: string }> }) {
  const sp = await searchParams;
  const coverDays = clamp(sp.cover, RESTOCK_DEFAULTS.coverDays, 120);
  const safetyDays = clamp(sp.safety, RESTOCK_DEFAULTS.safetyDays, 60);
  const showAll = sp.all === "1";
  const db = await getDB();
  const canAi = can((await getAccess())?.role, "ai.use");
  const suppliers = list(db, "suppliers");
  const plan = restockPlan(db, { coverDays, safetyDays });
  const todo = plan.filter((r) => r.suggestQty > 0);
  const rows = showAll ? plan : todo;
  const value = todo.reduce((a, r) => a + r.suggestQty * r.unitCost, 0);
  const cheaper = todo.filter((r) => r.cheapest).length;
  const compared = rows.map((r) => ({ r, offers: priceComparison(db, r.sku) })).filter((x) => x.offers.length > 1);
  const noSupplier = todo.filter((r) => !r.supplierId).length;
  const qs = (o: Record<string, string | number>) => `/purchasing/restock?${new URLSearchParams(Object.entries({ cover: coverDays, safety: safetyDays, ...(showAll ? { all: 1 } : {}), ...o }).map(([k, v]) => [k, String(v)]))}`;

  return (
    <>
      <PageHeader
        title="Saran restock"
        subtitle={`Dihitung dari penjualan ${RESTOCK_DEFAULTS.windowDays} hari terakhir (penjualan bundle dihitung ke komponennya), lead time pemasok, stok tersedia, dan barang yang masih dalam perjalanan.`}
        actions={canAi ? <Link href="/ai/forecast" className="btn"><TrendingUp aria-hidden className="size-4" /> Minta AI meramal stok</Link> : undefined}
      />
      <StatRow>
        <Stat label="SKU perlu dipesan" value={number(todo.length)} tone={todo.length ? "warn" : "good"} />
        <Stat label="Total unit disarankan" value={number(todo.reduce((a, r) => a + r.suggestQty, 0))} />
        <Stat label="Perkiraan biaya" value={rupiah(value)} hint={cheaper ? `${number(cheaper)} SKU ada pemasok lebih murah` : "Harga pemasok utama"} />
        <Stat label="Tanpa pemasok" value={number(noSupplier)} tone={noSupplier ? "warn" : "default"} hint={noSupplier ? "Pilih pemasok di tabel" : undefined} />
      </StatRow>

      <Card
        icon={<ListOrdered />}
        className="mt-4"
        title="Daftar saran"
        description={`Pesan jika (tersedia + dalam perjalanan) ≤ laju harian × (lead time + ${safetyDays} hari pengaman). Jumlah = laju × (lead time + ${safetyDays} + ${coverDays} hari stok) − posisi stok.`}
        actions={
          <form action="/purchasing/restock" className="flex flex-wrap items-end gap-2">
            {showAll && <input type="hidden" name="all" value="1" />}
            <div>
              <label htmlFor="rs-cover" className="label">Stok untuk (hari)</label>
              <input id="rs-cover" name="cover" type="number" min={0} max={120} defaultValue={coverDays} className="input w-24" />
            </div>
            <div>
              <label htmlFor="rs-safety" className="label">Pengaman (hari)</label>
              <input id="rs-safety" name="safety" type="number" min={0} max={60} defaultValue={safetyDays} className="input w-24" />
            </div>
            <button className="btn-soft">Hitung ulang</button>
            <Link href={qs({ all: showAll ? "" : 1 })} className="btn-ghost btn-sm">{showAll ? "Hanya yang perlu dipesan" : "Tampilkan semua SKU"}</Link>
          </form>
        }
      >
        {rows.length === 0 ? (
          <Empty icon={<PackageCheck aria-hidden />} title="Belum ada yang perlu dipesan" action={!showAll ? <Link href={qs({ all: 1 })} className="btn">Lihat semua SKU</Link> : undefined}>
            Stok tersedia dan barang dalam perjalanan masih cukup untuk lead time tiap pemasok.
          </Empty>
        ) : (
          <ActionForm action={poFromSuggestionsAction}>
            <div className="overflow-x-auto">
              <table className="table table-hover">
                <thead>
                  <tr>
                    <th className="w-10"><span className="sr-only">Pilih</span></th>
                    <th>Produk</th>
                    <th className="num">Terjual {RESTOCK_DEFAULTS.windowDays} hr</th>
                    <th className="num">Per hari</th>
                    <th className="num">Tersedia</th>
                    <th className="num">Dalam perjalanan</th>
                    <th className="num">Habis dalam</th>
                    <th>Pemasok</th>
                    <th className="num">Harga (Rp)</th>
                    <th className="num">Pesan</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.sku}>
                      <td>
                        <label className="grid min-h-11 place-items-center md:min-h-0">
                          <span className="sr-only">Pilih {r.sku}</span>
                          <input type="checkbox" name="pick" value={r.sku} defaultChecked={r.suggestQty > 0} className="size-4 accent-primary" />
                        </label>
                      </td>
                      <td className="min-w-52"><ProductCell name={r.name} sku={r.sku} href={`/products/${encodeURIComponent(r.sku)}`} thumb={false} /></td>
                      <td className="num">{number(r.sold)}</td>
                      <td className="num">{perDay.format(r.perDay)}</td>
                      <td className={`num font-semibold ${r.available === 0 ? "text-danger" : ""}`}>{number(r.available)}</td>
                      <td className="num">{number(r.incoming)}</td>
                      <td className={`num ${r.daysLeft !== null && r.daysLeft <= r.leadTimeDays ? "font-semibold text-warning" : ""}`}>{r.daysLeft === null ? "-" : `${number(r.daysLeft)} hr`}</td>
                      <td className="min-w-44">
                        <label className="sr-only" htmlFor={`sup-${r.sku}`}>Pemasok {r.sku}</label>
                        <select id={`sup-${r.sku}`} name={`sup:${r.sku}`} defaultValue={r.supplierId ?? ""} className="input w-full">
                          <option value="">Pilih pemasok</option>
                          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                        <span className="text-[12px] text-muted">Lead time {r.leadTimeDays} hr{r.supplierId ? "" : ` (bawaan ${DEFAULT_LEAD_TIME})`}</span>
                      </td>
                      <td className="num min-w-36">
                        {number(r.unitCost)}
                        <div className="text-[12px] text-muted">{PRICE_SOURCE_LABEL[r.priceSource]}</div>
                        {r.cheapest && (
                          <div className="text-[12px] font-semibold text-success">
                            Termurah: {r.cheapest.name}, {number(r.cheapest.unitCost)}
                          </div>
                        )}
                      </td>
                      <td className="num">
                        <label className="sr-only" htmlFor={`qty-${r.sku}`}>Jumlah pesan {r.sku}</label>
                        <input id={`qty-${r.sku}`} name={`qty:${r.sku}`} type="number" inputMode="numeric" min={0} defaultValue={r.suggestQty} className="input w-24 text-right tabular-nums" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-end justify-end gap-3 border-t border-border p-4 md:p-5">
              <div>
                <label htmlFor="rs-wh" className="label">Gudang tujuan</label>
                <select id="rs-wh" name="warehouseId" defaultValue={db.settings.defaultWarehouseId} className="input w-full">{db.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
              </div>
              <SubmitButton icon={<ClipboardPlus aria-hidden className="size-4" />}>Buat PO draft dari yang dipilih</SubmitButton>
            </div>
            <p className="px-4 pb-4 text-xs text-muted md:px-5">Satu PO draft dibuat per pemasok. Harga beli diisi dari daftar harga pemasok yang dipilih, lalu harga terakhir darinya, lalu HPP. Periksa dan pesan dari halaman PO.</p>
          </ActionForm>
        )}
      </Card>

      <Card icon={<Scale />} className="mt-4" title="Perbandingan harga pemasok" description="SKU di daftar atas yang punya harga dari lebih dari satu pemasok. Termurah ditandai; ganti pemasok di tabel atas bila perlu.">
        {compared.length === 0 ? (
          <Empty title="Belum ada pembanding">Isi daftar harga di halaman pemasok agar harga antar pemasok bisa dibandingkan.</Empty>
        ) : (
          <div className="divide-y divide-border">
            {compared.map(({ r, offers }) => (
              <section key={r.sku} aria-label={`Harga ${r.sku}`}>
                <h3 className="px-4 pt-4 text-sm font-semibold md:px-5"><span className="code">{r.sku}</span> <span className="font-normal text-muted">{r.name}</span></h3>
                <PriceCompareTable offers={offers} hpp={db.products.find((p) => p.sku === r.sku)?.cost} />
              </section>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
