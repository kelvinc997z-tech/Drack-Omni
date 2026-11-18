import { Plus } from "lucide-react";
import { saveProductAction } from "@/app/actions";
import type { Product } from "@/lib/types";
import { ActionForm, SubmitButton } from "./action-form";

export function ProductForm({ product }: { product?: Product }) {
  const isNew = !product;
  const id = (f: string) => `${isNew ? "new" : "edit"}-${f}`;
  return (
    <ActionForm action={saveProductAction} inlineError className="grid grid-cols-2 gap-x-3 gap-y-4 p-4 md:p-5 md:grid-cols-4">
      <input type="hidden" name="isNew" value={isNew ? "1" : "0"} />
      <div className="col-span-2 md:col-span-1">
        <label htmlFor={id("sku")} className="label">SKU</label>
        {isNew ? (
          <input id={id("sku")} name="sku" required className="input w-full font-mono uppercase" placeholder="KAO-BSC-PTH-M" autoComplete="off" />
        ) : (
          <input id={id("sku")} name="sku" readOnly value={product.sku} className="input w-full font-mono" />
        )}
        <p className="hint">{isNew ? "Kode unik, tidak bisa diubah setelah disimpan." : "SKU tidak bisa diubah."}</p>
      </div>
      <div className="col-span-2 md:col-span-2">
        <label htmlFor={id("name")} className="label">Nama produk</label>
        <input id={id("name")} name="name" required defaultValue={product?.name} className="input w-full" />
      </div>
      <div className="col-span-2 md:col-span-1">
        <label htmlFor={id("category")} className="label">Kategori</label>
        <input id={id("category")} name="category" defaultValue={product?.category} className="input w-full" />
      </div>
      <div>
        <label htmlFor={id("cost")} className="label">HPP / modal (Rp)</label>
        <input id={id("cost")} name="cost" type="number" inputMode="numeric" min={0} required defaultValue={product?.cost} className="input w-full text-right tabular-nums" />
      </div>
      <div>
        <label htmlFor={id("price")} className="label">Harga jual (Rp)</label>
        <input id={id("price")} name="price" type="number" inputMode="numeric" min={0} required defaultValue={product?.price} className="input w-full text-right tabular-nums" />
      </div>
      <div>
        <label htmlFor={id("weight")} className="label">Berat (gram)</label>
        <input id={id("weight")} name="weightGram" type="number" inputMode="numeric" min={0} required defaultValue={product?.weightGram ?? 200} className="input w-full text-right tabular-nums" />
      </div>
      <div>
        <label htmlFor={id("emoji")} className="label">Ikon <span className="font-normal text-muted">(opsional)</span></label>
        <input id={id("emoji")} name="emoji" defaultValue={product?.emoji ?? "📦"} className="input w-full" maxLength={4} />
        <p className="hint">Emoji untuk label internal.</p>
      </div>
      <div className="col-span-2 flex justify-end border-t border-border pt-4 md:col-span-4">
        <SubmitButton icon={isNew ? <Plus aria-hidden className="size-4" /> : undefined}>{isNew ? "Tambah produk" : "Simpan perubahan"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
