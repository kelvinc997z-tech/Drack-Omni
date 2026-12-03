import { saveLandedCostAction } from "@/app/stock-pro-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { dateOnly, number } from "@/lib/format";
import { LC_KIND_LABEL, LC_KINDS, LC_METHOD_LABEL, LC_METHODS } from "@/lib/inventory/landed-costs";
import { receivedValueOf } from "@/lib/inventory/supplier-prices";
import type { DB, LandedCost } from "@/lib/types";

/** Create or edit a landed-cost draft: POs (received only), cost lines, allocation method, vendor. */
export function LandedCostForm({ db, lc, preselect = [], today }: { db: DB; lc?: LandedCost; preselect?: string[]; today: string }) {
  const pos = (db.purchaseOrders ?? []).filter((p) => !p.dropship && p.receipts.length > 0).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const chosen = new Set(lc?.poIds ?? preselect);
  const supplierName = (id: string) => db.suppliers?.find((s) => s.id === id)?.name ?? "Pemasok dihapus";
  const lines = [...(lc?.lines ?? []), ...Array.from({ length: Math.max(0, 3 - (lc?.lines.length ?? 0)) }, (_, i) => ({ kind: LC_KINDS[(lc?.lines.length ?? 0) + i] ?? "other", label: "", amount: 0 }))];
  return (
    <ActionForm action={saveLandedCostAction} inlineError className="divide-y divide-border">
      {lc && <input type="hidden" name="id" value={lc.id} />}
      <fieldset className="p-4 md:p-5">
        <legend className="text-sm font-semibold">1. PO yang menanggung biaya</legend>
        <p className="hint mb-2">Hanya PO yang sudah menerima barang. Biaya dibagi ke barang yang diterima.</p>
        {pos.length === 0 ? (
          <p className="text-sm text-muted">Belum ada PO yang menerima barang.</p>
        ) : (
          <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-md border border-border">
            {pos.map((p) => (
              <li key={p.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-surface-2">
                  <input type="checkbox" name="poId" value={p.id} defaultChecked={chosen.has(p.id)} className="size-4 accent-primary" />
                  <span className="code">{p.number}</span>
                  <span className="min-w-0 flex-1 truncate">{supplierName(p.supplierId)}</span>
                  <span className="text-xs whitespace-nowrap text-muted">{dateOnly(p.receipts[0].at)} · Rp{number(receivedValueOf(p))}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      <fieldset className="p-4 md:p-5">
        <legend className="text-sm font-semibold">2. Biaya</legend>
        <div className="mt-2 overflow-x-auto">
          <table className="table table-flush">
            <thead><tr><th>Jenis</th><th>Keterangan</th><th className="num">Nominal (Rp)</th></tr></thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={i}>
                  <td>
                    <label className="sr-only" htmlFor={`lk-${i}`}>Jenis biaya {i + 1}</label>
                    <select id={`lk-${i}`} name="lineKind" defaultValue={l.kind} className="input w-40">{LC_KINDS.map((k) => <option key={k} value={k}>{LC_KIND_LABEL[k]}</option>)}</select>
                  </td>
                  <td><label className="sr-only" htmlFor={`ll-${i}`}>Keterangan biaya {i + 1}</label><input id={`ll-${i}`} name="lineLabel" defaultValue={l.label} maxLength={60} className="input w-full min-w-40" placeholder={i === 0 ? "Truk Bandung–Jakarta" : ""} /></td>
                  <td className="num"><label className="sr-only" htmlFor={`la-${i}`}>Nominal biaya {i + 1}</label><input id={`la-${i}`} name="lineAmount" inputMode="numeric" defaultValue={l.amount || ""} className="input w-36 text-right tabular-nums" placeholder="0" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="hint">Baris dengan nominal kosong diabaikan.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="lc-date" className="label">Tanggal biaya</label>
            <input id="lc-date" name="date" type="date" required defaultValue={lc?.date ?? today} className="input w-full" />
          </div>
          <div>
            <label htmlFor="lc-method" className="label">Dibagi berdasarkan</label>
            <select id="lc-method" name="method" defaultValue={lc?.method ?? "value"} className="input w-full">{LC_METHODS.map((m) => <option key={m} value={m}>{LC_METHOD_LABEL[m]}</option>)}</select>
          </div>
          <div>
            <label htmlFor="lc-note" className="label">Catatan <span className="font-normal text-muted">(opsional)</span></label>
            <input id="lc-note" name="note" defaultValue={lc?.note ?? ""} maxLength={200} className="input w-full" />
          </div>
        </div>
        <p className="hint mt-1">Berat memakai berat produk × jumlah diterima; bila semua berat 0, dibagi menurut nilai.</p>
      </fieldset>

      <fieldset className="grid gap-3 p-4 sm:grid-cols-2 md:p-5">
        <legend className="text-sm font-semibold">3. Ditagih oleh <span className="font-normal text-muted">(opsional)</span></legend>
        <div>
          <label htmlFor="lc-vendor" className="label">Vendor</label>
          <select id="lc-vendor" name="vendorId" defaultValue={lc?.vendorId ?? ""} className="input w-full">
            <option value="">Dibayar langsung, tanpa hutang</option>
            {(db.suppliers ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="lc-terms" className="label">Termin (hari)</label>
          <input id="lc-terms" name="termsDays" type="number" inputMode="numeric" min={0} max={180} defaultValue={lc?.termsDays ?? ""} placeholder="Ikut termin vendor" className="input w-full" />
        </div>
        <p className="hint sm:col-span-2">Dengan vendor, biaya ini punya hutang sendiri dan tampil di Hutang pemasok.</p>
      </fieldset>

      <div className="flex flex-wrap items-center justify-end gap-3 p-4 md:p-5">
        <SubmitButton>{lc ? "Simpan & hitung ulang alokasi" : "Simpan draft & lihat alokasi"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
