import { Link2, Unlink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { attachVariantAction, detachVariantAction, groupPricingAction } from "@/app/inventory-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { EditVariantGroupForm } from "@/components/inventory/catalog-forms";
import { Card, PageHeader, ProductThumb, Stat } from "@/components/ui";
import { getDB } from "@/lib/data";
import { stockOf } from "@/lib/erp";
import { number, rupiah } from "@/lib/format";
import { list } from "@/lib/inventory/store";

export default async function VariantGroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDB();
  const group = list(db, "variantGroups").find((g) => g.id === id);
  if (!group) notFound();
  const variants = db.products
    .filter((p) => p.groupId === group.id)
    .sort((a, b) => {
      for (const o of group.options) {
        const d = o.values.indexOf(a.options?.[o.name] ?? "") - o.values.indexOf(b.options?.[o.name] ?? "");
        if (d) return d;
      }
      return a.sku.localeCompare(b.sku);
    });
  const totals = variants.reduce((a, v) => { const s = stockOf(db, v.sku); return { onHand: a.onHand + s.onHand, available: a.available + s.available }; }, { onHand: 0, available: 0 });
  const singles = db.products.filter((p) => !p.groupId && !p.bundle?.length);
  const threshold = db.settings.lowStockThreshold;
  const empty = variants.filter((v) => stockOf(db, v.sku).available === 0).length;

  return (
    <>
      <PageHeader title={group.name} subtitle={<><span className="code">{group.baseSku}</span> · {group.category} · {group.options.map((o) => o.name).join(" × ")}</>} back={{ href: "/products", label: "Semua produk" }} leading={<ProductThumb name={group.name} size="lg" />} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Jumlah varian" value={number(variants.length)} />
        <Stat label="Stok fisik (semua varian)" value={number(totals.onHand)} />
        <Stat label="Tersedia" value={number(totals.available)} />
        <Stat label="Varian habis" value={number(empty)} tone={empty ? "danger" : "good"} />
      </div>

      <Card title="Stok per varian" description="Fisik / dipesan per gudang. Klik SKU untuk ubah harga atau HPP satu varian." className="mt-4">
        <div className="overflow-x-auto">
          <table className="table table-hover">
            <thead>
              <tr>
                {group.options.map((o) => <th key={o.name}>{o.name}</th>)}
                <th>SKU</th>
                <th className="num">Harga</th>
                {db.warehouses.map((w) => <th key={w.id} className="num">{w.name}</th>)}
                <th className="num">Tersedia</th>
                <th><span className="sr-only">Aksi</span></th>
              </tr>
            </thead>
            <tbody>
              {variants.map((v) => {
                const s = stockOf(db, v.sku);
                return (
                  <tr key={v.sku}>
                    {group.options.map((o) => <td key={o.name} className="font-medium">{v.options?.[o.name] ?? "-"}</td>)}
                    <td><Link href={`/products/${encodeURIComponent(v.sku)}`} className="code text-primary hover:underline">{v.sku}</Link></td>
                    <td className="num">{rupiah(v.price)}</td>
                    {db.warehouses.map((w) => {
                      const r = db.stock.find((x) => x.sku === v.sku && x.warehouseId === w.id);
                      return <td key={w.id} className="num">{number(r?.onHand ?? 0)} <span className="text-muted">/ {number(r?.reserved ?? 0)}</span></td>;
                    })}
                    <td className="num">
                      {s.available === 0 ? <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">Habis</span> : <span className={`font-semibold ${s.available <= threshold ? "text-warning" : ""}`}>{number(s.available)}</span>}
                    </td>
                    <td className="text-right">
                      <ActionForm action={detachVariantAction} confirm={`Lepas ${v.sku} dari grup? SKU, stok dan listingnya tetap ada.`}>
                        <input type="hidden" name="sku" value={v.sku} />
                        <SubmitButton className="btn-ghost btn-sm" icon={<Unlink aria-hidden className="size-4" />} aria-label={`Lepas ${v.sku} dari grup`}>Lepas</SubmitButton>
                      </ActionForm>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-3">
        <Card title="Opsi varian"><EditVariantGroupForm group={group} /></Card>
        <Card title="Harga semua varian" description="Isi salah satu atau keduanya; yang kosong tidak diubah.">
          <ActionForm action={groupPricingAction} inlineError className="space-y-3 p-4 md:p-5">
            <input type="hidden" name="groupId" value={group.id} />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="gp-price" className="label">Harga jual (Rp)</label>
                <input id="gp-price" name="price" type="number" inputMode="numeric" min={0} className="input w-full text-right tabular-nums" />
              </div>
              <div>
                <label htmlFor="gp-cost" className="label">HPP (Rp)</label>
                <input id="gp-cost" name="cost" type="number" inputMode="numeric" min={0} className="input w-full text-right tabular-nums" />
              </div>
            </div>
            <SubmitButton className="btn w-full">Terapkan ke {number(variants.length)} varian</SubmitButton>
          </ActionForm>
        </Card>
        <Card title="Jadikan SKU lama varian" description="Gabungkan produk satu-SKU yang sudah ada ke grup ini, tanpa mengubah SKU, stok, atau listingnya.">
          <ActionForm action={attachVariantAction} inlineError className="space-y-3 p-4 md:p-5">
            <input type="hidden" name="groupId" value={group.id} />
            <div>
              <label htmlFor="at-sku" className="label">Produk</label>
              <select id="at-sku" name="sku" className="input w-full">{singles.map((p) => <option key={p.sku} value={p.sku}>{p.sku}: {p.name}</option>)}</select>
            </div>
            {group.options.map((o) => (
              <div key={o.name}>
                <label htmlFor={`at-${o.name}`} className="label">{o.name}</label>
                <select id={`at-${o.name}`} name={`val:${o.name}`} className="input w-full">{o.values.map((v) => <option key={v} value={v}>{v}</option>)}</select>
              </div>
            ))}
            <SubmitButton className="btn w-full" icon={<Link2 aria-hidden className="size-4" />}>Jadikan varian</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
