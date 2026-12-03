"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { addPoLineAction } from "@/app/inventory-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";

export type LineOption = { sku: string; name: string; unitCost: number; sourceLabel: string; minQty?: number; base?: string; units?: { name: string; factor: number }[] };

const idr = new Intl.NumberFormat("id-ID");

/** Add-line form of a draft PO: the cost field fills in from the supplier's price for the chosen SKU. */
export function PoLineForm({ poId, options, supplierName }: { poId: string; options: LineOption[]; supplierName: string }) {
  const [sku, setSku] = useState(options[0]?.sku ?? "");
  const opt = options.find((o) => o.sku === sku);
  const [cost, setCost] = useState(String(opt?.unitCost ?? ""));
  const [unit, setUnit] = useState("");
  const factor = opt?.units?.find((u) => u.name === unit)?.factor ?? 1;
  const base = opt?.base ?? "pcs";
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
            setUnit("");
            setCost(String(options.find((o) => o.sku === e.target.value)?.unitCost ?? ""));
          }}
          className="input w-full"
        >
          {options.map((p) => <option key={p.sku} value={p.sku}>{p.sku}: {p.name}</option>)}
        </select>
      </div>
      {opt?.units?.length ? (
        <div>
          <label htmlFor="l-uom" className="label">Satuan</label>
          <select
            id="l-uom"
            name="uom"
            value={unit}
            onChange={(e) => {
              const f = opt.units!.find((u) => u.name === e.target.value)?.factor ?? 1;
              setUnit(e.target.value);
              setCost(String(Math.round(opt.unitCost * f)));
            }}
            className="input w-full"
          >
            <option value="">{base}</option>
            {opt.units.map((u) => <option key={u.name} value={u.name}>{u.name} (isi {idr.format(u.factor)} {base})</option>)}
          </select>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="l-qty" className="label">Jumlah{unit ? ` (${unit})` : ""}</label>
          <input id="l-qty" name="qty" type="number" inputMode="numeric" min={1} required placeholder={opt?.minQty ? `min. ${opt.minQty}` : undefined} className="input w-full" />
        </div>
        <div>
          <label htmlFor="l-cost" className="label">Harga per {unit || base} (Rp)</label>
          <input id="l-cost" name="unitCost" type="number" inputMode="numeric" min={0} value={cost} onChange={(e) => setCost(e.target.value)} className="input w-full" aria-describedby="l-cost-hint" />
        </div>
      </div>
      <p id="l-cost-hint" className="hint" aria-live="polite">
        {opt ? <>Terisi dari {opt.sourceLabel} {supplierName}: Rp{idr.format(opt.unitCost)}/{base}{factor > 1 ? ` × ${idr.format(factor)} = Rp${idr.format(Math.round(opt.unitCost * factor))}/${unit}` : ""}{opt.minQty ? `, minimal order ${idr.format(opt.minQty)} ${base}` : ""}.</> : null}
      </p>
      <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8">
        <input type="checkbox" name="savePrice" value="1" className="size-4 accent-primary" />
        Simpan harga ini ke daftar harga {supplierName}
      </label>
      <SubmitButton className="btn w-full" icon={<Plus aria-hidden className="size-4" />}>Tambah ke PO</SubmitButton>
    </ActionForm>
  );
}
