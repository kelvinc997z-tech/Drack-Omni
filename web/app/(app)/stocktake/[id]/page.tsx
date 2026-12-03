import { Ban, CheckCheck, ClipboardList, PackagePlus, Save, ScanBarcode } from "lucide-react";
import { notFound } from "next/navigation";
import { cancelStocktakeAction, postStocktakeAction, saveCountsAction, scanCountAction } from "@/app/inventory-actions";
import { addStocktakeLotAction } from "@/app/stock-pro-actions";
import { findLot, isTracked } from "@/lib/inventory/lots";
import { Fragment } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { BinChip, StocktakeBadge } from "@/components/inventory/badges";
import { Card, PageHeader, Stat, StatRow } from "@/components/ui";
import { getDB } from "@/lib/data";
import { dateTime, number, rupiah } from "@/lib/format";
import { binOf, compareBins } from "@/lib/inventory/bins";
import { list } from "@/lib/inventory/store";

function Delta({ n }: { n: number }) {
  return <span className={`font-semibold ${n > 0 ? "text-success" : n < 0 ? "text-danger" : "text-muted"}`}>{n > 0 ? "+" : n < 0 ? "−" : ""}{number(Math.abs(n))}</span>;
}

export default async function StocktakeDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDB();
  const st = list(db, "stocktakes").find((s) => s.id === id);
  if (!st) notFound();
  const wh = db.warehouses.find((w) => w.id === st.warehouseId);
  const counting = st.status === "counting";
  const rows = st.lines
    .map((l) => {
      const r = db.stock.find((x) => x.sku === l.sku && x.warehouseId === st.warehouseId);
      const p = db.products.find((x) => x.sku === l.sku);
      const system = r?.onHand ?? 0;
      // While counting the difference is against the live system stock (what posting applies);
      // after posting, against the snapshot taken when the session opened.
      const base = counting ? system : l.snapshot;
      // Lot-counted lines: the difference is per counted lot, against the live lot quantity (what posting applies).
      const lotDelta = counting && l.lots?.some((e) => e.counted !== null) ? l.lots.reduce((a, e) => a + (e.counted === null ? 0 : e.counted - (findLot(db, l.sku, st.warehouseId, e.lotNo)?.qty ?? 0)), 0) : null;
      return { ...l, name: p?.name ?? l.sku, cost: p?.cost ?? 0, bin: binOf(db, l.sku, st.warehouseId), system, reserved: r?.reserved ?? 0, delta: l.counted === null ? null : lotDelta ?? l.counted - base, byLot: !!l.lots?.length && isTracked(db, l.sku) };
    })
    .sort((a, b) => compareBins(a.bin, b.bin) || a.sku.localeCompare(b.sku));
  const counted = rows.filter((r) => r.counted !== null);
  const blocked = counting ? counted.filter((r) => r.counted! < r.reserved) : [];
  const plus = counted.reduce((a, r) => a + Math.max(0, r.delta!), 0);
  const minus = counted.reduce((a, r) => a + Math.min(0, r.delta!), 0);
  const value = counted.reduce((a, r) => a + r.delta! * r.cost, 0);

  return (
    <>
      <PageHeader
        title={<span className="font-mono">{st.number}</span>}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><StocktakeBadge status={st.status} />{wh?.name ?? st.warehouseId} · dibuat {dateTime(st.createdAt)}{st.postedAt ? ` · diposting ${dateTime(st.postedAt)}` : ""}{st.note ? ` · ${st.note}` : ""}</span>}
        back={{ href: "/stocktake", label: "Semua sesi opname" }}
        actions={
          counting ? (
            <ActionForm action={cancelStocktakeAction} confirm="Batalkan sesi ini? Hitungan tidak akan diposting.">
              <input type="hidden" name="id" value={st.id} />
              <SubmitButton className="btn-ghost" icon={<Ban aria-hidden className="size-4" />}>Batalkan sesi</SubmitButton>
            </ActionForm>
          ) : undefined
        }
      />
      <StatRow>
        <Stat label="SKU dihitung" value={`${number(counted.length)} / ${number(rows.length)}`} />
        <Stat label="Lebih" value={`+${number(plus)}`} tone={plus ? "good" : "default"} />
        <Stat label="Kurang" value={number(minus)} tone={minus ? "danger" : "default"} />
        <Stat label="Nilai selisih (HPP)" value={rupiah(value)} tone={value < 0 ? "danger" : "default"} />
      </StatRow>

      {counting && (
        <Card icon={<ScanBarcode />} title="Scan barang" description="Scan barcode atau ketik SKU, lalu Enter. Setiap scan menambah hitungan. Produk berbatch: scan label GS1 yang memuat lot." className="mt-4">
          <ActionForm action={scanCountAction} inlineError className="flex flex-wrap items-end gap-3 p-4 md:p-5">
            <input type="hidden" name="id" value={st.id} />
            <div className="min-w-56 flex-1">
              <label htmlFor="scan-code" className="label">SKU / barcode</label>
              <input id="scan-code" name="code" autoFocus autoComplete="off" required className="input w-full font-mono" placeholder="Arahkan scanner ke sini" />
            </div>
            <div>
              <label htmlFor="scan-qty" className="label">Jumlah</label>
              <input id="scan-qty" name="qty" type="number" inputMode="numeric" min={1} defaultValue={1} className="input w-24" />
            </div>
            <SubmitButton className="btn">Tambah</SubmitButton>
          </ActionForm>
        </Card>
      )}

      <Card
        icon={<ClipboardList />}
        className="mt-4"
        title={counting ? "Hitungan" : "Hasil opname"}
        description={counting ? "Urut berdasarkan lokasi rak. Kosongkan untuk melewati SKU; SKU yang tidak dihitung tidak diubah. Selisih dihitung terhadap stok sistem saat ini." : "Selisih terhadap stok saat sesi dibuat."}
      >
        <ActionForm action={saveCountsAction} inlineError>
          <input type="hidden" name="id" value={st.id} />
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>Rak</th><th>Produk</th><th className="num">Saat dibuat</th>{counting && <th className="num">Sistem kini</th>}{counting && <th className="num">Dipesan</th>}<th className="num">Hitungan</th><th className="num">Selisih</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const bad = blocked.includes(r);
                  return (
                    <Fragment key={r.sku}>
                    <tr className={bad ? "[&>td]:bg-danger-soft/60" : ""}>
                      <td className="whitespace-nowrap"><BinChip code={r.bin} /></td>
                      <td className="min-w-52">
                        <span className="block font-medium">{r.name}</span>
                        <span className="code block text-muted">{r.sku}</span>
                        {bad && <span className="block text-xs font-medium text-danger">Di bawah stok dipesan ({number(r.reserved)})</span>}
                      </td>
                      <td className="num">{number(r.snapshot)}</td>
                      {counting && <td className="num">{number(r.system)}</td>}
                      {counting && <td className="num text-muted">{number(r.reserved)}</td>}
                      <td className="num">
                        {counting && r.byLot ? (
                          <span className="text-xs text-muted">{r.counted === null ? "Hitung per lot" : <>Total <span className="font-semibold text-fg">{number(r.counted)}</span></>}</span>
                        ) : counting ? (
                          <>
                            <label className="sr-only" htmlFor={`cnt-${r.sku}`}>Hitungan {r.sku}</label>
                            <input id={`cnt-${r.sku}`} name={`count:${r.sku}`} type="number" inputMode="numeric" min={0} defaultValue={r.counted ?? ""} aria-invalid={bad || undefined} className="input w-24 text-right tabular-nums" />
                          </>
                        ) : r.counted === null ? <span className="text-xs text-muted">Tidak dihitung</span> : number(r.counted)}
                      </td>
                      <td className="num">{r.delta === null ? <span className="text-muted">-</span> : <Delta n={r.delta} />}</td>
                    </tr>
                    {r.byLot && r.lots!.map((e) => (
                      <tr key={`${r.sku}@${e.lotNo}`} className="[&>td]:bg-surface-2/60">
                        <td />
                        <td className="pl-8 text-xs">Lot <span className="code">{e.lotNo}</span> <span className="text-muted">{e.expiry ? `exp ${e.expiry}` : "tanpa tanggal"}</span></td>
                        <td className="num text-xs">{number(e.snapshot)}</td>
                        {counting && <td className="num text-xs">{number(findLot(db, r.sku, st.warehouseId, e.lotNo)?.qty ?? 0)}</td>}
                        {counting && <td />}
                        <td className="num">
                          {counting ? (
                            <>
                              <label className="sr-only" htmlFor={`cnt-${r.sku}-${e.lotNo}`}>Hitungan {r.sku} lot {e.lotNo}</label>
                              <input id={`cnt-${r.sku}-${e.lotNo}`} name={`count:${r.sku}@${e.lotNo}`} type="number" inputMode="numeric" min={0} defaultValue={e.counted ?? ""} className="input w-24 text-right tabular-nums" />
                            </>
                          ) : e.counted === null ? <span className="text-xs text-muted">Tidak dihitung</span> : number(e.counted)}
                        </td>
                        <td className="num text-xs">{e.counted === null ? <span className="text-muted">-</span> : <Delta n={e.counted - (counting ? findLot(db, r.sku, st.warehouseId, e.lotNo)?.qty ?? 0 : e.snapshot)} />}</td>
                      </tr>
                    ))}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {counting && (
            <div className="flex justify-end border-t border-border p-4 md:p-5">
              <SubmitButton className="btn" icon={<Save aria-hidden className="size-4" />}>Simpan hitungan</SubmitButton>
            </div>
          )}
        </ActionForm>
      </Card>

      {counting && rows.some((r) => isTracked(db, r.sku)) && (
        <Card icon={<PackagePlus />} title="Lot yang belum ada di daftar" description="Lot ditemukan di rak tapi tidak tercatat. Ditambahkan dengan hitungan 0; isi hitungannya di tabel." className="mt-4">
          <ActionForm action={addStocktakeLotAction} inlineError className="flex flex-wrap items-end gap-3 p-4 md:p-5">
            <input type="hidden" name="id" value={st.id} />
            <div className="min-w-48 flex-1">
              <label htmlFor="nl-sku" className="label">Produk</label>
              <select id="nl-sku" name="sku" className="input w-full">{rows.filter((r) => isTracked(db, r.sku)).map((r) => <option key={r.sku} value={r.sku}>{r.sku}: {r.name}</option>)}</select>
            </div>
            <div>
              <label htmlFor="nl-lot" className="label">No. lot</label>
              <input id="nl-lot" name="lotNo" required autoComplete="off" className="input w-36 font-mono uppercase" />
            </div>
            <div>
              <label htmlFor="nl-exp" className="label">Kedaluwarsa</label>
              <input id="nl-exp" name="expiry" type="date" className="input w-40" />
            </div>
            <SubmitButton className="btn">Tambah lot</SubmitButton>
          </ActionForm>
        </Card>
      )}

      {counting && (
        <Card icon={<CheckCheck />} title="Posting penyesuaian" className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 md:p-5">
            <p className="max-w-2xl text-sm text-muted">
              {blocked.length
                ? `${blocked.length} SKU dihitung di bawah stok yang sudah dipesan. Periksa ulang hitungannya atau proses pesanannya dulu.`
                : counted.length
                  ? `${counted.filter((r) => r.delta !== 0).length} SKU akan disesuaikan (mutasi "Stock opname ${st.number}"), lalu stok disinkronkan ke marketplace. Simpan hitungan sebelum posting.`
                  : "Belum ada SKU yang dihitung."}
            </p>
            <ActionForm action={postStocktakeAction} confirm={`Posting ${st.number}? Stok fisik akan diubah sesuai hitungan.`}>
              <input type="hidden" name="id" value={st.id} />
              <SubmitButton icon={<CheckCheck aria-hidden className="size-4" />}>Posting penyesuaian</SubmitButton>
            </ActionForm>
          </div>
        </Card>
      )}
    </>
  );
}
