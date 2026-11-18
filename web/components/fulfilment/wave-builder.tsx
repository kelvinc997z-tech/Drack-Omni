"use client";

import { Layers } from "lucide-react";
import { useState } from "react";
import { createWaveAction } from "@/app/fulfilment-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";

export type WaveCandidate = { id: string; externalOrderId: string; buyerName: string; warehouseId: string; warehouseName: string; units: number; status: string; tags: string };

export function WaveBuilder({ candidates }: { candidates: WaveCandidate[] }) {
  const warehouses = [...new Map(candidates.map((c) => [c.warehouseId, c.warehouseName])).entries()];
  const [wh, setWh] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const shown = candidates.filter((c) => !wh || c.warehouseId === wh);
  const ids = shown.filter((c) => sel.has(c.id)).map((c) => c.id);
  const allOn = shown.length > 0 && ids.length === shown.length;
  const units = shown.filter((c) => sel.has(c.id)).reduce((a, c) => a + c.units, 0);

  if (candidates.length === 0) {
    return <p className="px-4 py-8 text-center text-sm text-muted md:px-5">Semua pesanan Perlu Diproses dan Siap Kirim sudah masuk wave. Wave baru bisa dibuat setelah ada pesanan masuk.</p>;
  }

  return (
    <ActionForm action={createWaveAction}>
      {ids.map((id) => <input key={id} type="hidden" name="ids" value={id} />)}
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 md:px-5">
        <label className="flex min-h-11 items-center gap-2.5 text-sm font-medium md:min-h-9">
          <input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(shown.map((c) => c.id)))} />
          Pilih semua ({shown.length})
        </label>
        {warehouses.length > 1 && (
          <div className="flex items-center gap-2">
            <label htmlFor="wv-wh" className="text-sm text-muted">Gudang</label>
            <select id="wv-wh" value={wh} onChange={(e) => setWh(e.target.value)} className="input w-44">
              <option value="">Semua gudang</option>
              {warehouses.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </div>
        )}
        <div className="ml-auto flex items-center gap-3">
          <span className="text-sm text-muted tabular-nums" aria-live="polite">{ids.length} pesanan · {units} unit</span>
          <SubmitButton className="btn-primary" icon={<Layers aria-hidden className="size-4" />}>Buat wave</SubmitButton>
        </div>
      </div>
      <ul className="max-h-[26rem] divide-y divide-border overflow-y-auto">
        {shown.map((c) => (
          <li key={c.id}>
            <label className={`flex min-h-12 items-center gap-3 px-4 py-2 text-sm md:px-5 ${sel.has(c.id) ? "bg-primary-soft/60" : "hover:bg-surface-2"}`}>
              <input
                type="checkbox"
                checked={sel.has(c.id)}
                onChange={() =>
                  setSel((s) => {
                    const n = new Set(s);
                    if (n.has(c.id)) n.delete(c.id);
                    else n.add(c.id);
                    return n;
                  })
                }
              />
              <span className="min-w-0 flex-1">
                <span className="code font-medium">{c.externalOrderId}</span>
                <span className="block truncate text-xs text-muted">{c.buyerName} · {c.status} · {c.warehouseName}{c.tags ? ` · ${c.tags}` : ""}</span>
              </span>
              <span className="tabular-nums text-muted">{c.units} unit</span>
            </label>
          </li>
        ))}
      </ul>
    </ActionForm>
  );
}
