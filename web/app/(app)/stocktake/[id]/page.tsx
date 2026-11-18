import { Ban, CheckCheck, Save, ScanBarcode } from "lucide-react";
import { notFound } from "next/navigation";
import { cancelStocktakeAction, postStocktakeAction, saveCountsAction, scanCountAction } from "@/app/inventory-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { BinChip, StocktakeBadge } from "@/components/inventory/badges";
import { Card, PageHeader, Stat } from "@/components/ui";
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
      return { ...l, name: p?.name ?? l.sku, cost: p?.cost ?? 0, bin: binOf(db, l.sku, st.warehouseId), system, reserved: r?.reserved ?? 0, delta: l.counted === null ? null : l.counted - base };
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
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="SKU dihitung" value={`${number(counted.length)} / ${number(rows.length)}`} />
        <Stat label="Lebih" value={`+${number(plus)}`} tone={plus ? "good" : "default"} />
        <Stat label="Kurang" value={number(minus)} tone={minus ? "danger" : "default"} />
        <Stat label="Nilai selisih (HPP)" value={rupiah(value)} tone={value < 0 ? "danger" : "default"} />
      </div>

      {counting && (
        <Card title={<span className="inline-flex items-center gap-2"><ScanBarcode aria-hidden className="size-4 text-muted" />Scan barang</span>} description="Scan barcode atau ketik SKU, lalu Enter. Setiap scan menambah hitungan." className="mt-4">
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
                    <tr key={r.sku} className={bad ? "[&>td]:bg-danger-soft/60" : ""}>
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
                        {counting ? (
                          <>
                            <label className="sr-only" htmlFor={`cnt-${r.sku}`}>Hitungan {r.sku}</label>
                            <input id={`cnt-${r.sku}`} name={`count:${r.sku}`} type="number" inputMode="numeric" min={0} defaultValue={r.counted ?? ""} aria-invalid={bad || undefined} className="input w-24 text-right tabular-nums" />
                          </>
                        ) : r.counted === null ? <span className="text-xs text-muted">Tidak dihitung</span> : number(r.counted)}
                      </td>
                      <td className="num">{r.delta === null ? <span className="text-muted">-</span> : <Delta n={r.delta} />}</td>
                    </tr>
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

      {counting && (
        <Card title="Posting penyesuaian" className="mt-4">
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
