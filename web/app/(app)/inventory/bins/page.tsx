import { Save } from "lucide-react";
import Link from "next/link";
import { saveBinsAction } from "@/app/inventory-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Empty, PageHeader, ProductCell } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { number } from "@/lib/format";
import { binOf, compareBins } from "@/lib/inventory/bins";

export default async function BinsPage({ searchParams }: { searchParams: Promise<{ wh?: string }> }) {
  await requireAccess("inventory.adjust");
  const { wh: whParam } = await searchParams;
  const db = await getDB();
  const wh = db.warehouses.find((w) => w.id === whParam) ?? db.warehouses.find((w) => w.id === db.settings.defaultWarehouseId) ?? db.warehouses[0];
  const rows = db.products
    .filter((p) => !p.bundle?.length)
    .map((p) => ({ p, bin: wh ? binOf(db, p.sku, wh.id) : null, onHand: db.stock.find((s) => s.sku === p.sku && s.warehouseId === wh?.id)?.onHand ?? 0 }))
    .sort((a, b) => compareBins(a.bin, b.bin) || a.p.sku.localeCompare(b.p.sku));
  const missing = rows.filter((r) => !r.bin).length;

  return (
    <>
      <PageHeader
        title="Lokasi rak"
        subtitle="Kode rak/bin per SKU per gudang, misalnya A-01-03 (lorong-rak-tingkat). Picking list diurutkan berdasarkan kode ini."
        back={{ href: "/inventory", label: "Stok & Gudang" }}
      />
      <nav aria-label="Pilih gudang" className="mb-4 overflow-x-auto">
        <ul className="seg">
          {db.warehouses.map((w) => (
            <li key={w.id}>
              <Link href={`/inventory/bins?wh=${w.id}`} aria-current={w.id === wh?.id ? "page" : undefined} className="seg-item">{w.name}</Link>
            </li>
          ))}
        </ul>
      </nav>
      {!wh ? (
        <Card><Empty title="Belum ada gudang">Tambahkan gudang dulu untuk mengatur lokasi rak.</Empty></Card>
      ) : (
        <Card title={`${wh.name} (${wh.city})`} description={missing ? `${number(missing)} SKU belum punya lokasi rak.` : "Semua SKU sudah punya lokasi rak."}>
          {rows.length === 0 ? (
            <Empty title="Belum ada produk">Tambahkan produk di halaman Produk.</Empty>
          ) : (
            <ActionForm action={saveBinsAction}>
              <input type="hidden" name="warehouseId" value={wh.id} />
              <div className="overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Produk</th><th className="num">Stok fisik</th><th>Kode rak</th></tr></thead>
                  <tbody>
                    {rows.map(({ p, bin, onHand }) => (
                      <tr key={p.sku}>
                        <td className="min-w-52"><ProductCell name={p.name} sku={p.sku} thumb={false} /></td>
                        <td className="num">{number(onHand)}</td>
                        <td>
                          <label className="sr-only" htmlFor={`bin-${p.sku}`}>Kode rak {p.sku}</label>
                          <input id={`bin-${p.sku}`} name={`bin:${p.sku}`} defaultValue={bin ?? ""} placeholder="A-01-01" autoComplete="off" className="input w-36 font-mono uppercase" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-border p-4 md:p-5">
                <p className="hint">Kosongkan untuk menghapus lokasi. Huruf kecil otomatis jadi kapital.</p>
                <SubmitButton icon={<Save aria-hidden className="size-4" />}>Simpan lokasi</SubmitButton>
              </div>
            </ActionForm>
          )}
        </Card>
      )}
    </>
  );
}
