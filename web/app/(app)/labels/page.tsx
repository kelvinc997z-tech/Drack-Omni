import { generateBarcodesAction, setBarcodePrefixAction } from "@/app/stock-pro-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PrintButton } from "@/components/fulfilment/print-button";
import { BarcodeSvg } from "@/components/inventory/barcode-svg";
import { Card, Empty, PageHeader } from "@/components/ui";
import { getAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { rupiah } from "@/lib/format";
import { DEFAULT_BARCODE_PREFIX } from "@/lib/inventory/barcodes";
import type { Product } from "@/lib/types";

// Label sheets in millimetres. A4 sticker sheets print without page margins (the sheet has its own);
// thermal labels print one label per page at the roll width.
const LAYOUTS = {
  a4x21: { label: "A4 · 3 × 7 (70 × 42 mm)", cols: 3, rows: 7, w: 70, h: 42.3, page: "A4", pageW: 210, pageH: 297 },
  a4x24: { label: "A4 · 3 × 8 (70 × 37 mm)", cols: 3, rows: 8, w: 70, h: 37, page: "A4", pageW: 210, pageH: 297 },
  t58: { label: "Thermal 58 mm (58 × 40 mm)", cols: 1, rows: 1, w: 58, h: 40, page: "58mm 40mm", pageW: 58, pageH: 40 },
  t80: { label: "Thermal 80 mm (80 × 50 mm)", cols: 1, rows: 1, w: 80, h: 50, page: "80mm 50mm", pageW: 80, pageH: 50 },
} as const;
type LayoutKey = keyof typeof LAYOUTS;

type Sp = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const many = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

function Label({ p, showPrice, w, h }: { p: Product; showPrice: boolean; w: number; h: number }) {
  const code = p.barcode ?? p.sku;
  return (
    <div className="flex flex-col overflow-hidden bg-white px-[3mm] py-[2.5mm] text-black" style={{ width: `${w}mm`, height: `${h}mm` }}>
      <p className="line-clamp-2 shrink-0 text-[9pt] leading-tight font-semibold">{p.name}</p>
      <p className="mt-[0.5mm] flex shrink-0 justify-between gap-2 font-mono text-[7.5pt]">
        <span className="truncate">{p.sku}</span>
        {showPrice && <span className="font-sans text-[9pt] font-bold whitespace-nowrap">{rupiah(p.price)}</span>}
      </p>
      <div className="mt-[1mm] min-h-0 flex-1">
        <BarcodeSvg value={code} type={p.barcode ? p.barcodeType : "code128"} showText={false} stretch className="h-full w-full" />
      </div>
      <p className="shrink-0 text-center font-mono text-[7.5pt] leading-none tracking-wider">{code}</p>
    </div>
  );
}

export default async function LabelsPage({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams;
  const db = await getDB();
  const role = (await getAccess())?.role;
  const layoutKey: LayoutKey = one(sp.layout) in LAYOUTS ? (one(sp.layout) as LayoutKey) : "a4x21";
  const layout = LAYOUTS[layoutKey];
  const showPrice = one(sp.price) !== "0";
  const chosen = new Set(many(sp.sku));
  const products = db.products;
  const copies = (sku: string) => Math.min(200, Math.max(1, Number(one(sp[`n:${sku}`])) || 1));
  const labels = products.filter((p) => chosen.has(p.sku)).flatMap((p) => Array.from({ length: copies(p.sku) }, () => p));
  const perPage = layout.cols * layout.rows;
  const pages = Array.from({ length: Math.ceil(labels.length / perPage) }, (_, i) => labels.slice(i * perPage, (i + 1) * perPage));
  const missing = products.filter((p) => !p.barcode);
  const missingChosen = missing.filter((p) => chosen.has(p.sku));
  const marginX = (layout.pageW - layout.cols * layout.w) / 2;
  const marginY = (layout.pageH - layout.rows * layout.h) / 2;

  return (
    <>
      <style>{`@media print { @page { size: ${layout.page}; margin: 0; } .label-page { break-after: page; } .label-page:last-child { break-after: auto; } }`}</style>
      <div className="no-print">
        <PageHeader
          title="Label barcode"
          subtitle="Cetak label berisi nama, SKU, harga, dan barcode untuk rak, kemasan, atau kasir. Barcode digambar langsung (EAN-13, UPC-A, Code 128), tanpa layanan luar."
          actions={labels.length ? <PrintButton label={`Cetak ${labels.length} label`} /> : undefined}
        />
        <Card title="Pilih produk dan ukuran label">
          <form action="/labels" className="divide-y divide-border">
            <div className="flex flex-wrap items-end gap-4 p-4 md:p-5">
              <div>
                <label htmlFor="lb-layout" className="label">Ukuran</label>
                <select id="lb-layout" name="layout" defaultValue={layoutKey} className="input">
                  {Object.entries(LAYOUTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </div>
              <fieldset>
                <legend className="label">Harga</legend>
                <div className="flex gap-4">
                  <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8"><input type="radio" name="price" value="1" defaultChecked={showPrice} className="size-4 accent-primary" />Tampilkan</label>
                  <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8"><input type="radio" name="price" value="0" defaultChecked={!showPrice} className="size-4 accent-primary" />Sembunyikan</label>
                </div>
              </fieldset>
            </div>
            <div className="max-h-[28rem] overflow-auto">
              <table className="table">
                <thead><tr><th className="w-10"><span className="sr-only">Pilih</span></th><th>Produk</th><th>Barcode</th><th className="num">Jumlah label</th></tr></thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.sku}>
                      <td>
                        <label className="grid min-h-11 place-items-center md:min-h-0">
                          <span className="sr-only">Pilih {p.sku}</span>
                          <input type="checkbox" name="sku" value={p.sku} defaultChecked={chosen.has(p.sku)} className="size-4 accent-primary" />
                        </label>
                      </td>
                      <td className="min-w-48">{p.name}<div className="code text-xs text-muted">{p.sku}</div></td>
                      <td className="code text-xs">{p.barcode ?? <span className="font-sans text-warning">Belum ada</span>}</td>
                      <td className="num"><label className="sr-only" htmlFor={`n-${p.sku}`}>Jumlah label {p.sku}</label><input id={`n-${p.sku}`} name={`n:${p.sku}`} type="number" inputMode="numeric" min={1} max={200} defaultValue={copies(p.sku)} className="input w-20 text-right tabular-nums" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end p-4 md:p-5"><button className="btn-primary">Tampilkan pratinjau</button></div>
          </form>
        </Card>

        {missing.length > 0 && can(role, "inventory.adjust") && (
          <Card className="mt-4" title={`${missing.length} produk belum punya barcode`} description={`Label tanpa barcode memakai Code 128 dari SKU. Buat EAN-13 internal dengan awalan ${db.settings.barcodePrefix || DEFAULT_BARCODE_PREFIX} (rentang toko GS1, hanya untuk dipakai di toko sendiri).`}>
            <div className="flex flex-wrap items-end justify-between gap-3 p-4 md:p-5">
              <ActionForm action={generateBarcodesAction}>
                {missingChosen.map((p) => <input key={p.sku} type="hidden" name="sku" value={p.sku} />)}
                <SubmitButton className="btn">{missingChosen.length ? `Buat untuk ${missingChosen.length} produk terpilih` : `Buat untuk ${missing.length} produk`}</SubmitButton>
              </ActionForm>
              {can(role, "products.edit") && (
                <ActionForm action={setBarcodePrefixAction} inlineError className="flex items-end gap-2">
                  <div>
                    <label htmlFor="lb-prefix" className="label">Awalan EAN-13</label>
                    <input id="lb-prefix" name="prefix" inputMode="numeric" defaultValue={db.settings.barcodePrefix ?? DEFAULT_BARCODE_PREFIX} className="input w-28 font-mono" />
                  </div>
                  <SubmitButton className="btn-ghost">Simpan awalan</SubmitButton>
                </ActionForm>
              )}
            </div>
          </Card>
        )}

        <h2 className="mt-6 mb-3 text-[15px] font-semibold">Pratinjau {labels.length ? `(${labels.length} label, ${pages.length} halaman)` : ""}</h2>
        {labels.length === 0 && (
          <Card>
            <Empty title="Belum ada label">Centang produk dan isi jumlah label, lalu tekan Tampilkan pratinjau.</Empty>
          </Card>
        )}
      </div>

      {pages.length > 0 && (
        <div className="overflow-x-auto pb-4 print:overflow-visible print:pb-0">
          <div className="flex flex-col items-start gap-4 print:block">
            {pages.map((page, i) => (
              <section
                key={i}
                aria-label={`Halaman label ${i + 1}`}
                className="label-page shrink-0 bg-white shadow-sm ring-1 ring-border print:shadow-none print:ring-0"
                style={{ width: `${layout.pageW}mm`, height: `${layout.pageH}mm`, padding: `${marginY}mm ${marginX}mm`, display: "grid", gridTemplateColumns: `repeat(${layout.cols}, ${layout.w}mm)`, gridAutoRows: `${layout.h}mm` }}
              >
                {page.map((p, k) => <Label key={k} p={p} showPrice={showPrice} w={layout.w} h={layout.h} />)}
              </section>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
