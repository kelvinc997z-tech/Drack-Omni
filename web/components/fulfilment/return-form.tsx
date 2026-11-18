"use client";

import { Send } from "lucide-react";
import { useState } from "react";
import { createReturnAction } from "@/app/fulfilment-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { RETURN_CONDITION_LABEL, RETURN_REASONS } from "@/lib/fulfilment/common";
import { rupiah } from "@/lib/format";
import type { ReturnCondition } from "@/lib/types";

export type ReturnLine = { index: number; sku: string | null; name: string; price: number; ordered: number; left: number };

export function ReturnForm({ orderId, lines }: { orderId: string; lines: ReturnLine[] }) {
  const [qty, setQty] = useState<Record<number, number>>({});
  const [refund, setRefund] = useState<number | null>(null);
  const goods = lines.reduce((a, l) => a + (qty[l.index] ?? 0) * l.price, 0);
  const shown = refund ?? goods;

  return (
    <ActionForm action={createReturnAction} inlineError className="grid gap-4 md:gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <input type="hidden" name="orderId" value={orderId} />
      <section className="card min-w-0">
        <div className="border-b border-border px-4 py-3.5 md:px-5">
          <h2 className="text-[15px] font-semibold">Barang yang diretur</h2>
          <p className="mt-0.5 text-xs text-muted">Barang layak jual masuk stok lagi saat diterima di gudang. Barang rusak dicatat, tidak menambah stok.</p>
        </div>
        <ul className="divide-y divide-border">
          {lines.map((l) => (
            <li key={l.index} className="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_7rem_10rem] sm:items-end md:px-5">
              <input type="hidden" name="line" value={l.index} />
              <div className="min-w-0">
                <p className="font-medium">{l.name}</p>
                <p className="text-xs text-muted"><span className="code">{l.sku ?? "SKU belum di-mapping"}</span> · dipesan {l.ordered} · {rupiah(l.price)}{l.left < l.ordered ? ` · sisa bisa diretur ${l.left}` : ""}</p>
              </div>
              <div>
                <label htmlFor={`rq-${l.index}`} className="label">Jumlah</label>
                <input
                  id={`rq-${l.index}`}
                  name={`qty_${l.index}`}
                  type="number"
                  min={0}
                  max={l.left}
                  inputMode="numeric"
                  disabled={l.left === 0}
                  value={qty[l.index] ?? 0}
                  onChange={(e) => setQty((q) => ({ ...q, [l.index]: Math.min(l.left, Math.max(0, Math.floor(Number(e.target.value) || 0))) }))}
                  className="input w-full text-right tabular-nums"
                />
              </div>
              <div>
                <label htmlFor={`rc-${l.index}`} className="label">Kondisi</label>
                <select id={`rc-${l.index}`} name={`cond_${l.index}`} defaultValue="sellable" disabled={l.left === 0} className="input w-full">
                  {(Object.keys(RETURN_CONDITION_LABEL) as ReturnCondition[]).map((c) => <option key={c} value={c}>{RETURN_CONDITION_LABEL[c]}</option>)}
                </select>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <aside className="card min-w-0 space-y-3 p-4 md:p-5">
        <div>
          <label htmlFor="rt-reason" className="label">Alasan</label>
          <select id="rt-reason" name="reason" required defaultValue="" className="input w-full">
            <option value="" disabled>Pilih alasan…</option>
            {RETURN_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="rt-note" className="label">Catatan</label>
          <textarea id="rt-note" name="note" rows={2} placeholder="mis. bukti video unboxing, kurir pengembalian" className="input w-full py-2" />
        </div>
        <div>
          <label htmlFor="rt-refund" className="label">Nominal refund</label>
          <input id="rt-refund" name="refundAmount" type="number" min={0} inputMode="numeric" value={shown} onChange={(e) => setRefund(Math.max(0, Math.floor(Number(e.target.value) || 0)))} className="input w-full text-right tabular-nums" />
          <p className="hint mt-1">Nilai barang dipilih: {rupiah(goods)}. Bisa diubah lagi saat retur diselesaikan.</p>
        </div>
        <SubmitButton className="btn-primary w-full" icon={<Send aria-hidden className="size-4" />}>Ajukan retur</SubmitButton>
      </aside>
    </ActionForm>
  );
}
