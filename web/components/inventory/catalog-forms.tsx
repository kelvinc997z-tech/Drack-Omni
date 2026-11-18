import { Layers, Plus, Save } from "lucide-react";
import { createBundleAction, createVariantGroupAction, updateBundleAction, updateVariantGroupAction } from "@/app/inventory-actions";
import type { BundleComponent, Product, VariantGroup } from "@/lib/types";
import { ActionForm, SubmitButton } from "../action-form";

/** Option rows (up to 3): name + comma-separated values. */
function OptionRows({ prefix, options }: { prefix: string; options?: VariantGroup["options"] }) {
  const fixed = options?.length ?? 0;
  const count = options ? fixed : 3;
  return (
    <fieldset className="space-y-3">
      <legend className="label">Opsi varian</legend>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-2">
          <div>
            <label htmlFor={`${prefix}-o${i}`} className="sr-only">Nama opsi {i + 1}</label>
            <input id={`${prefix}-o${i}`} name={`opt${i + 1}Name`} defaultValue={options?.[i]?.name ?? (i === 0 ? "Ukuran" : i === 1 ? "Warna" : "")} placeholder={i === 0 ? "Ukuran" : i === 1 ? "Warna" : "Opsi lain (opsional)"} className="input w-full" />
          </div>
          <div>
            <label htmlFor={`${prefix}-v${i}`} className="sr-only">Nilai opsi {i + 1}, pisahkan dengan koma</label>
            <input id={`${prefix}-v${i}`} name={`opt${i + 1}Values`} defaultValue={options?.[i]?.values.join(", ")} placeholder={i === 0 ? "S, M, L, XL" : i === 1 ? "Hitam, Putih" : ""} className="input w-full" />
          </div>
        </div>
      ))}
      <p className="hint">Pisahkan nilai dengan koma. {options ? "Nilai baru membuat SKU baru; nilai yang dihapus menghapus SKU yang belum pernah dipakai." : "Kosongkan baris yang tidak dipakai. Setiap kombinasi jadi satu SKU dengan stok sendiri."}</p>
    </fieldset>
  );
}

export function NewVariantGroupForm() {
  return (
    <ActionForm action={createVariantGroupAction} inlineError className="grid gap-x-3 gap-y-4 p-4 md:grid-cols-4 md:p-5">
      <div className="md:col-span-2">
        <label htmlFor="vg-name" className="label">Nama produk</label>
        <input id="vg-name" name="name" required className="input w-full" placeholder="Kaos Polo Pique" />
      </div>
      <div>
        <label htmlFor="vg-sku" className="label">SKU induk</label>
        <input id="vg-sku" name="baseSku" required className="input w-full font-mono uppercase" placeholder="POLO-PQ" autoComplete="off" />
        <p className="hint">SKU varian: SKU induk + nilai opsi, mis. POLO-PQ-M-HITAM.</p>
      </div>
      <div>
        <label htmlFor="vg-cat" className="label">Kategori</label>
        <input id="vg-cat" name="category" className="input w-full" />
      </div>
      <div className="md:col-span-4"><OptionRows prefix="vg-new" /></div>
      <div>
        <label htmlFor="vg-cost" className="label">HPP per unit (Rp)</label>
        <input id="vg-cost" name="cost" type="number" inputMode="numeric" min={0} required className="input w-full text-right tabular-nums" />
      </div>
      <div>
        <label htmlFor="vg-price" className="label">Harga jual (Rp)</label>
        <input id="vg-price" name="price" type="number" inputMode="numeric" min={0} required className="input w-full text-right tabular-nums" />
      </div>
      <div>
        <label htmlFor="vg-weight" className="label">Berat (gram)</label>
        <input id="vg-weight" name="weightGram" type="number" inputMode="numeric" min={0} required defaultValue={200} className="input w-full text-right tabular-nums" />
      </div>
      <div className="flex items-end justify-end">
        <SubmitButton icon={<Layers aria-hidden className="size-4" />}>Buat varian</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function EditVariantGroupForm({ group }: { group: VariantGroup }) {
  return (
    <ActionForm action={updateVariantGroupAction} inlineError className="space-y-4 p-4 md:p-5">
      <input type="hidden" name="groupId" value={group.id} />
      <div>
        <label htmlFor="vg-edit-name" className="label">Nama produk</label>
        <input id="vg-edit-name" name="name" defaultValue={group.name} className="input w-full" />
      </div>
      <OptionRows prefix="vg-edit" options={group.options} />
      <div className="flex justify-end">
        <SubmitButton className="btn" icon={<Save aria-hidden className="size-4" />}>Simpan opsi</SubmitButton>
      </div>
    </ActionForm>
  );
}

/** Component rows: existing components plus empty rows to add more. */
function ComponentRows({ products, components }: { products: Product[]; components?: BundleComponent[] }) {
  const rows = [...(components ?? []), ...Array.from({ length: components ? 2 : 4 }, () => ({ sku: "", qty: 1 }))];
  return (
    <fieldset>
      <legend className="label">Komponen</legend>
      <div className="space-y-2">
        {rows.map((c, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
            <div>
              <label htmlFor={`cmp-${i}`} className="sr-only">SKU komponen {i + 1}</label>
              <select id={`cmp-${i}`} name="compSku" defaultValue={c.sku} className="input w-full">
                <option value="">{components && i >= components.length ? "Tambah komponen" : "Tidak dipakai"}</option>
                {products.map((p) => <option key={p.sku} value={p.sku}>{p.sku}: {p.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={`cmpq-${i}`} className="sr-only">Jumlah per bundle</label>
              <input id={`cmpq-${i}`} name="compQty" type="number" inputMode="numeric" min={1} defaultValue={c.qty} className="input w-full text-right tabular-nums" />
            </div>
          </div>
        ))}
      </div>
      <p className="hint mt-1.5">Jumlah = unit komponen per 1 bundle. Stok bundle = jumlah paket lengkap yang bisa dirakit dari stok komponen.</p>
    </fieldset>
  );
}

export function NewBundleForm({ products }: { products: Product[] }) {
  return (
    <ActionForm action={createBundleAction} inlineError className="grid gap-x-3 gap-y-4 p-4 md:grid-cols-4 md:p-5">
      <div>
        <label htmlFor="bd-sku" className="label">SKU bundle</label>
        <input id="bd-sku" name="sku" required className="input w-full font-mono uppercase" placeholder="BDL-KAOS-3" autoComplete="off" />
      </div>
      <div className="md:col-span-2">
        <label htmlFor="bd-name" className="label">Nama bundle</label>
        <input id="bd-name" name="name" required className="input w-full" placeholder="Paket Kaos Isi 3" />
      </div>
      <div>
        <label htmlFor="bd-price" className="label">Harga jual (Rp)</label>
        <input id="bd-price" name="price" type="number" inputMode="numeric" min={0} required className="input w-full text-right tabular-nums" />
      </div>
      <div className="md:col-span-3"><ComponentRows products={products} /></div>
      <div className="flex flex-col justify-between gap-4">
        <div>
          <label htmlFor="bd-cat" className="label">Kategori</label>
          <input id="bd-cat" name="category" defaultValue="Bundle" className="input w-full" />
          <p className="hint">HPP bundle = jumlah HPP komponen, dihitung otomatis.</p>
        </div>
        <SubmitButton icon={<Plus aria-hidden className="size-4" />}>Buat bundle</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function EditBundleForm({ product, products }: { product: Product; products: Product[] }) {
  return (
    <ActionForm action={updateBundleAction} inlineError className="space-y-4 p-4 md:p-5">
      <input type="hidden" name="sku" value={product.sku} />
      <ComponentRows products={products.filter((p) => p.sku !== product.sku)} components={product.bundle} />
      <p className="hint">Pesanan yang sudah memesan stok tetap memakai komposisi lama.</p>
      <div className="flex justify-end">
        <SubmitButton className="btn" icon={<Save aria-hidden className="size-4" />}>Simpan komponen</SubmitButton>
      </div>
    </ActionForm>
  );
}
