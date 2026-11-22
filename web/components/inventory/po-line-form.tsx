"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { addPoLineAction } from "@/app/inventory-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";

export type LineOption = { sku: string; name: string; unitCost: number; sourceLabel: string; minQty?: number };

const idr = new Intl.NumberFormat("id-ID");

/** Add-line form of a draft PO: the cost field fills in from the supplier's price for the chosen SKU. */
export function PoLineForm({ poId, options, supplierName }: { poId: string; options: LineOption[]; supplierName: string }) {
  const [sku, setSku] = useState(options[0]?.sku ?? "");
  const opt = options.find((o) => o.sku === sku);
  const [cost, setCost] = useState(String(opt?.unitCost ?? ""));
  return (
    <ActionForm action={addPoLineAction} inlineError className="space-y-3 p-4 md:p-5">
      <input type="hidden" name="id" value={poId} />
      <div>
        <label htmlFor="l-sku" className="label">Produk</label>
        <select
          id="l-sku"
          name="sku"
          value={sku}
          onChange={(e) => {
            setSku(e.target.value);
            setCost(String(options.find((o) => o.sku === e.target.value)?.unitCost ?? ""));
          }}
          className="input w-full"
        >
          {options.map((p) => <option key={p.sku} value={p.sku}>{p.sku}: {p.name}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="l-qty" className="label">Jumlah</label>
          <input id="l-qty" name="qty" type="number" inputMode="numeric" min={1} required placeholder={opt?.minQty ? `min. ${opt.minQty}` : undefined} className="input w-full" />
        </div>
        <div>
          <label htmlFor="l-cost" className="label">Harga beli (Rp)</label>
          <input id="l-cost" name="unitCost" type="number" inputMode="numeric" min={0} value={cost} onChange={(e) => setCost(e.target.value)} className="input w-full" aria-describedby="l-cost-hint" />
        </div>
      </div>
      <p id="l-cost-hint" className="hint" aria-live="polite">
        {opt ? <>Terisi dari {opt.sourceLabel} {supplierName}: Rp{idr.format(opt.unitCost)}{opt.minQty ? `, minimal order ${idr.format(opt.minQty)}` : ""}.</> : null}
      </p>
      <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8">
        <input type="checkbox" name="savePrice" value="1" className="size-4 accent-primary" />
        Simpan harga ini ke daftar harga {supplierName}
      </label>
      <SubmitButton className="btn w-full" icon={<Plus aria-hidden className="size-4" />}>Tambah ke PO</SubmitButton>
    </ActionForm>
  );
}
