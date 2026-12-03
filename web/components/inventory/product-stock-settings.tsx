import { saveReorderRulesAction, savePurchaseUnitsAction, setBarcodeAction, setDropshipAction, setTrackLotsAction } from "@/app/stock-pro-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { BarcodeSvg } from "@/components/inventory/barcode-svg";
import { ExpiryText, LotStateTag } from "@/components/inventory/lot-bits";
import { Card, CardLink } from "@/components/ui";
import { can, type Role } from "@/lib/auth/roles";
import { number, rupiah } from "@/lib/format";
import { BARCODE_TYPE_LABEL, detectBarcodeType } from "@/lib/inventory/barcodes";
import { fefoSort, listLots, today } from "@/lib/inventory/lots";
import { rulesFor } from "@/lib/inventory/reorder";
import { baseUnitOf, purchaseUnitsOf } from "@/lib/inventory/uom";
import type { DB, Product } from "@/lib/types";

/** Inventory settings of one product (detail page): units, barcode, lots, min/max, dropship, recipe. */
export function ProductStockSettings({ db, p, role }: { db: DB; p: Product; role: Role | undefined }) {
  const edit = can(role, "products.edit");
  const adjust = can(role, "inventory.adjust");
  const bundle = !!p.bundle?.length;
  const base = baseUnitOf(p);
  const units = purchaseUnitsOf(p);
  const day = today();
  const lots = fefoSort(listLots(db).filter((l) => l.sku === p.sku && l.qty > 0));
  const rules = rulesFor(db, p.sku);
  const suppliers = db.suppliers ?? [];
  const bom = (db.boms ?? []).find((b) => b.sku === p.sku);
  const usedInBom = (db.boms ?? []).filter((b) => b.components.some((c) => c.sku === p.sku));
  const whName = (id: string) => db.warehouses.find((w) => w.id === id)?.name ?? id;
  const unitRows = [...units, ...Array.from({ length: Math.max(0, 3 - units.length) }, () => ({ name: "", factor: 0 }))];

  return (
    <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
      <Card title="Barcode" description="Dipakai untuk scan packing, stock opname, kasir, dan label." actions={<CardLink href={`/labels?sku=${encodeURIComponent(p.sku)}`}>Cetak label</CardLink>}>
        <div className="flex flex-wrap items-center gap-4 p-4 md:p-5">
          {p.barcode ? (
            <figure className="w-48">
              <div className="rounded-md border border-border bg-white p-2"><BarcodeSvg value={p.barcode} type={p.barcodeType} className="h-auto w-full" /></div>
              <figcaption className="mt-1 text-center text-xs text-muted">{BARCODE_TYPE_LABEL[p.barcodeType ?? detectBarcodeType(p.barcode)]}</figcaption>
            </figure>
          ) : (
            <p className="text-sm text-muted">Belum ada barcode. Isi kode dari kemasan, atau buat EAN-13 internal.</p>
          )}
        </div>
        {edit && (
          <ActionForm action={setBarcodeAction} inlineError className="flex flex-wrap items-end gap-3 border-t border-border p-4 md:p-5">
            <input type="hidden" name="sku" value={p.sku} />
            <div className="min-w-44 flex-1">
              <label htmlFor="bc-code" className="label">Kode barcode</label>
              <input id="bc-code" name="barcode" defaultValue={p.barcode ?? ""} inputMode="text" autoComplete="off" className="input w-full font-mono" placeholder="EAN-13, UPC-A, atau teks Code 128" />
            </div>
            <div>
              <label htmlFor="bc-type" className="label">Jenis</label>
              <select id="bc-type" name="barcodeType" defaultValue={p.barcodeType ?? ""} className="input">
                <option value="">Otomatis</option>
                <option value="ean13">EAN-13</option>
                <option value="upca">UPC-A</option>
                <option value="code128">Code 128</option>
              </select>
            </div>
            <SubmitButton className="btn">Simpan barcode</SubmitButton>
            {!p.barcode && <SubmitButton name="op" value="generate" className="btn-ghost">Buat EAN-13 internal</SubmitButton>}
            <p className="hint w-full">Digit cek EAN-13 dan UPC-A diperiksa. Kosongkan lalu simpan untuk menghapus.</p>
          </ActionForm>
        )}
      </Card>

      {!bundle && (
        <Card title="Satuan beli" description={`Stok, HPP, dan pesanan selalu dalam ${base}. PO boleh dipesan per satuan beli; saat diterima dikonversi ke ${base}.`}>
          {edit ? (
            <ActionForm action={savePurchaseUnitsAction} inlineError className="space-y-3 p-4 md:p-5">
              <input type="hidden" name="sku" value={p.sku} />
              <div className="max-w-48">
                <label htmlFor="u-base" className="label">Satuan dasar</label>
                <input id="u-base" name="baseUnit" defaultValue={base} className="input w-full" />
              </div>
              <table className="table table-flush">
                <thead><tr><th>Satuan beli</th><th className="num">Isi ({base})</th></tr></thead>
                <tbody>
                  {unitRows.map((u, i) => (
                    <tr key={i}>
                      <td><label className="sr-only" htmlFor={`u-name-${i}`}>Nama satuan {i + 1}</label><input id={`u-name-${i}`} name="unitName" defaultValue={u.name} className="input w-full" placeholder={i === 0 ? "karton" : i === 1 ? "lusin" : ""} /></td>
                      <td className="num"><label className="sr-only" htmlFor={`u-fac-${i}`}>Isi satuan {i + 1}</label><input id={`u-fac-${i}`} name="unitFactor" type="number" inputMode="numeric" min={2} defaultValue={u.factor || ""} className="input w-28 text-right tabular-nums" placeholder={i === 0 ? "24" : i === 1 ? "12" : ""} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="hint">Baris pertama jadi satuan saran restock (jumlah dibulatkan ke satuan utuh).</p>
              <SubmitButton className="btn">Simpan satuan</SubmitButton>
            </ActionForm>
          ) : (
            <p className="p-4 text-sm md:p-5">{units.length ? units.map((u) => `1 ${u.name} = ${u.factor} ${base}`).join(" · ") : `Hanya ${base}.`}</p>
          )}
        </Card>
      )}

      {!bundle && !p.dropship && (
        <Card title="Batch & kedaluwarsa" description={p.trackLots ? "Dilacak. Penerimaan meminta no. lot dan tanggal kedaluwarsa; pesanan mengambil lot terdekat (FEFO)." : "Tidak dilacak. Nyalakan untuk kosmetik, makanan, atau obat."} actions={p.trackLots ? <CardLink href="/lots">Semua lot</CardLink> : undefined}>
          {p.trackLots && (
            lots.length === 0 ? (
              <p className="px-4 pt-4 text-sm text-muted md:px-5">Belum ada stok berlot.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Gudang</th><th>Lot</th><th>Kedaluwarsa</th><th>Status</th><th className="num">Unit</th></tr></thead>
                  <tbody>
                    {lots.map((l) => (
                      <tr key={`${l.warehouseId}|${l.lotNo}`}>
                        <td className="text-xs whitespace-nowrap">{whName(l.warehouseId)}</td>
                        <td className="code">{l.lotNo}</td>
                        <td><ExpiryText lot={l} day={day} /></td>
                        <td><LotStateTag lot={l} day={day} /></td>
                        <td className="num">{number(l.qty)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}
          {edit && (
            <ActionForm action={setTrackLotsAction} className="flex flex-wrap items-center justify-between gap-3 p-4 md:p-5" confirm={p.trackLots ? "Matikan pelacakan batch? Data lot SKU ini dihapus, stok tetap." : undefined}>
              <input type="hidden" name="sku" value={p.sku} />
              <input type="hidden" name="on" value={p.trackLots ? "0" : "1"} />
              <p className="max-w-md text-xs text-muted">{p.trackLots ? "Mematikan menghapus data lot; jumlah stok tidak berubah." : "Stok yang sudah ada masuk lot AWAL tanpa tanggal. Hitung ulang lewat stock opname per lot."}</p>
              <SubmitButton className={p.trackLots ? "btn-ghost" : "btn"}>{p.trackLots ? "Matikan pelacakan" : "Lacak batch & kedaluwarsa"}</SubmitButton>
            </ActionForm>
          )}
        </Card>
      )}

      {!bundle && !p.dropship && (
        <Card title="Aturan min/max" description="Saran restock memesan sampai maksimum bila stok tersedia + dalam perjalanan di bawah minimum." actions={<CardLink href="/purchasing/restock?all=1">Saran restock</CardLink>}>
          {adjust ? (
            <ActionForm action={saveReorderRulesAction} inlineError>
              <div className="overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Gudang</th><th className="num">Minimum</th><th className="num">Maksimum</th></tr></thead>
                  <tbody>
                    {db.warehouses.map((w) => {
                      const r = rules.find((x) => x.warehouseId === w.id);
                      const key = `${p.sku}|${w.id}`;
                      return (
                        <tr key={w.id}>
                          <td>{w.name}</td>
                          <td className="num"><label className="sr-only" htmlFor={`min-${w.id}`}>Minimum {w.name}</label><input id={`min-${w.id}`} name={`min:${key}`} type="number" inputMode="numeric" min={0} defaultValue={r?.min ?? ""} className="input w-24 text-right tabular-nums" /></td>
                          <td className="num"><label className="sr-only" htmlFor={`max-${w.id}`}>Maksimum {w.name}</label><input id={`max-${w.id}`} name={`max:${key}`} type="number" inputMode="numeric" min={1} defaultValue={r?.max ?? ""} className="input w-24 text-right tabular-nums" /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4 md:p-5">
                <p className="hint max-w-md">Kosongkan keduanya untuk menghapus aturan. Minimum order pemasok dan satuan beli ikut diperhitungkan.</p>
                <SubmitButton className="btn">Simpan aturan</SubmitButton>
              </div>
            </ActionForm>
          ) : (
            <p className="p-4 text-sm md:p-5">{rules.length ? rules.map((r) => `${whName(r.warehouseId)}: min ${r.min}, maks ${r.max}`).join(" · ") : "Belum ada aturan."}</p>
          )}
        </Card>
      )}

      {!bundle && (
        <Card title="Dropship" description={p.dropship ? "Pemasok mengirim langsung ke pembeli. Stok gudang tidak dipakai untuk SKU ini." : "Tidak dropship. Stok marketplace mengikuti stok gudang."} actions={p.dropship ? <CardLink href="/dropship">PO dropship</CardLink> : undefined}>
          {edit ? (
            <ActionForm action={setDropshipAction} inlineError className="grid gap-3 p-4 sm:grid-cols-2 md:p-5">
              <input type="hidden" name="sku" value={p.sku} />
              <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2 md:min-h-8">
                <input type="checkbox" name="on" value="1" defaultChecked={!!p.dropship} className="size-4 accent-primary" />
                Dropship dari pemasok
              </label>
              <div>
                <label htmlFor="ds-sup" className="label">Pemasok</label>
                <select id="ds-sup" name="supplierId" defaultValue={p.dropship?.supplierId ?? suppliers.find((s) => s.skus.includes(p.sku))?.id ?? ""} className="input w-full">
                  <option value="">Pilih pemasok</option>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="ds-qty" className="label">Stok untuk marketplace</label>
                <input id="ds-qty" name="qty" type="number" inputMode="numeric" min={0} defaultValue={p.dropship?.qty ?? 0} className="input w-full tabular-nums" />
              </div>
              <fieldset className="sm:col-span-2">
                <legend className="label">Angka stok dari</legend>
                <div className="flex flex-wrap gap-4">
                  <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8"><input type="radio" name="source" value="supplier" defaultChecked={p.dropship?.source !== "manual"} className="size-4 accent-primary" />Info stok pemasok</label>
                  <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8"><input type="radio" name="source" value="manual" defaultChecked={p.dropship?.source === "manual"} className="size-4 accent-primary" />Angka saya sendiri</label>
                </div>
              </fieldset>
              <p className="hint sm:col-span-2">Setiap pesanan mengurangi angka ini dan masuk ke PO dropship draft untuk pemasok. Pembatalan mengembalikannya.</p>
              <div className="sm:col-span-2"><SubmitButton className="btn">Simpan dropship</SubmitButton></div>
            </ActionForm>
          ) : (
            <p className="p-4 text-sm md:p-5">{p.dropship ? `${suppliers.find((s) => s.id === p.dropship!.supplierId)?.name ?? "Pemasok"} · stok ${number(p.dropship.qty)}` : "Tidak dropship."}</p>
          )}
        </Card>
      )}

      {!bundle && !p.dropship && (
        <Card title="Produksi" description="Resep (BoM): bahan yang dirakit menjadi produk ini. Berbeda dari bundle: hasil produksi adalah stok fisik." actions={<CardLink href={bom ? "/production" : `/production?sku=${encodeURIComponent(p.sku)}#resep`}>{bom ? "Buka produksi" : "Buat resep"}</CardLink>}>
          {bom ? (
            <ul className="divide-y divide-border">
              {bom.components.map((c) => (
                <li key={c.sku} className="flex justify-between gap-3 px-4 py-2.5 text-sm md:px-5">
                  <span><span className="code">{c.sku}</span> <span className="text-muted">{db.products.find((x) => x.sku === c.sku)?.name}</span></span>
                  <span className="tabular-nums">× {number(c.qty)}</span>
                </li>
              ))}
              <li className="flex justify-between gap-3 px-4 py-2.5 text-sm md:px-5"><span>Biaya tambahan per unit</span><span className="tabular-nums">{rupiah(bom.extraCost)}</span></li>
            </ul>
          ) : (
            <p className="p-4 text-sm text-muted md:p-5">
              {usedInBom.length ? `Dipakai sebagai bahan di ${usedInBom.map((b) => b.sku).join(", ")}.` : "Belum ada resep untuk produk ini."}
            </p>
          )}
        </Card>
      )}
    </div>
  );
}
