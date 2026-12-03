"use client";

import { Plus, Save, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { createQuoteAction } from "@/app/sales-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { number, rupiah } from "@/lib/format";
import type { Pricelist } from "@/lib/sales/types";

export type QuoteProduct = { sku: string; name: string; price: number; free: Record<string, number> };
export type QuoteCustomer = { id: string; name: string; group: string; pricelistId: string | null };

type Line = { key: number; sku: string; qty: number; price: number | null };

/** Client copy of the pricelist rule (lib/sales/pricelists.ts resolvePrice), for the preview only; the server re-prices. */
function listPrice(base: number, sku: string, qty: number, pl: Pricelist | undefined) {
  if (!pl) return base;
  const hits = pl.rules.filter((r) => r.sku === sku && r.minQty <= qty);
  const apply = (kind: string, v: number) => (kind === "fixed" ? Math.round(v) : Math.max(0, Math.round((base * (100 - v)) / 100)));
  if (hits.length) {
    const top = Math.max(...hits.map((r) => r.minQty));
    return Math.min(...hits.filter((r) => r.minQty === top).map((r) => apply(r.kind, r.value)));
  }
  return pl.defaultPercent > 0 ? apply("percent", pl.defaultPercent) : base;
}

export function QuoteForm({ products, customers, pricelists, warehouses, defaultWarehouseId, defaultCustomer, canOverride, tax, defaultValid }: { products: QuoteProduct[]; customers: QuoteCustomer[]; pricelists: Pricelist[]; warehouses: { id: string; name: string }[]; defaultWarehouseId: string; defaultCustomer: string; canOverride: boolean; tax: { rate: number; inclusive: boolean } | null; defaultValid: string }) {
  const [customerId, setCustomerId] = useState(defaultCustomer);
  const [wh, setWh] = useState(defaultWarehouseId);
  const [lines, setLines] = useState<Line[]>([{ key: 1, sku: "", qty: 1, price: null }]);
  const [discount, setDiscount] = useState(0);
  const [fee, setFee] = useState(0);
  const pl = useMemo(() => pricelists.find((p) => p.id === customers.find((c) => c.id === customerId)?.pricelistId), [customerId, customers, pricelists]);
  const set = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const priced = lines.map((l) => {
    const p = products.find((x) => x.sku === l.sku);
    const auto = p ? listPrice(p.price, p.sku, l.qty, pl) : 0;
    return { ...l, p, auto, unit: canOverride && l.price !== null ? l.price : auto };
  });
  const gross = priced.reduce((a, l) => a + (l.p ? l.unit * l.qty : 0), 0);
  const net = Math.max(0, gross - discount);
  const ppn = tax ? (tax.inclusive ? net - Math.round((net * 10000) / (10000 + Math.round(tax.rate * 100))) : Math.round((net * Math.round(tax.rate * 100)) / 10000)) : 0;
  const total = (tax && !tax.inclusive ? net + ppn : net) + fee;

  return (
    <ActionForm action={createQuoteAction} inlineError className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-4">
        <section className="card grid gap-3 p-4 sm:grid-cols-2 md:p-5">
          <div className="sm:col-span-2">
            <label htmlFor="q-cust" className="label">Pelanggan</label>
            <select id="q-cust" name="customerId" value={customerId} onChange={(e) => setCustomerId(e.target.value)} required className="input w-full">
              <option value="">Pilih pelanggan…</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.group ? ` · ${c.group}` : ""}</option>)}
            </select>
            <p className="hint">{pl ? `Harga mengikuti "${pl.name}".` : customerId ? "Pelanggan tanpa daftar harga: harga normal." : "Pelanggan baru? Tambahkan dulu di halaman Pelanggan."}</p>
          </div>
          <div>
            <label htmlFor="q-wh" className="label">Gudang</label>
            <select id="q-wh" name="warehouseId" value={wh} onChange={(e) => setWh(e.target.value)} className="input w-full">{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
          </div>
          <div>
            <label htmlFor="q-valid" className="label">Berlaku sampai</label>
            <input id="q-valid" name="validUntil" type="date" defaultValue={defaultValid} className="input w-full" />
          </div>
        </section>

        <section className="card" aria-label="Barang">
          <ul className="divide-y divide-border">
            {priced.map((l, i) => {
              const free = l.p ? l.p.free[wh] ?? 0 : null;
              return (
                <li key={l.key} className="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_6rem_9rem_auto] sm:items-end md:px-5">
                  <div className="min-w-0">
                    <label htmlFor={`q-sku-${l.key}`} className="label">Produk {lines.length > 1 ? i + 1 : ""}</label>
                    <select id={`q-sku-${l.key}`} name="sku" value={l.sku} onChange={(e) => set(l.key, { sku: e.target.value, price: null })} className="input w-full" required={i === 0}>
                      <option value="">Pilih SKU…</option>
                      {products.map((x) => <option key={x.sku} value={x.sku}>{x.sku} · {x.name}</option>)}
                    </select>
                    {free !== null && <p className={`mt-1 text-xs ${l.qty > free ? "font-medium text-warning" : "text-muted"}`}>Stok bebas di gudang: {number(free)}{l.qty > free ? ". Belum cukup untuk dijadikan pesanan." : ""}</p>}
                  </div>
                  <div>
                    <label htmlFor={`q-qty-${l.key}`} className="label">Jumlah</label>
                    <input id={`q-qty-${l.key}`} name="qty" type="number" min={1} value={l.qty} onChange={(e) => set(l.key, { qty: Math.max(1, Math.floor(Number(e.target.value) || 1)) })} className="input w-full text-right tabular-nums" />
                  </div>
                  <div>
                    <label htmlFor={`q-price-${l.key}`} className="label">Harga satuan</label>
                    {canOverride ? (
                      <input id={`q-price-${l.key}`} name="price" type="number" min={0} value={l.price ?? l.auto} onChange={(e) => set(l.key, { price: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} className="input w-full text-right tabular-nums" />
                    ) : (
                      <>
                        <input id={`q-price-${l.key}`} value={number(l.auto)} readOnly aria-describedby="q-price-note" className="input w-full text-right tabular-nums" />
                        <input type="hidden" name="price" value="" />
                      </>
                    )}
                  </div>
                  <button type="button" className="btn-ghost btn-icon justify-self-end" aria-label={`Hapus produk ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                    <Trash2 aria-hidden className="size-4" />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 md:px-5">
            <button type="button" className="btn-soft" onClick={() => setLines((ls) => [...ls, { key: Math.max(...ls.map((x) => x.key)) + 1, sku: "", qty: 1, price: null }])}>
              <Plus aria-hidden className="size-4" /> Tambah produk
            </button>
            {!canOverride && <p id="q-price-note" className="hint">Harga dari daftar harga. Perubahan harga oleh Owner/Admin.</p>}
          </div>
        </section>
      </div>

      <aside className="card min-w-0 space-y-3 self-start p-4 md:p-5">
        {canOverride ? (
          <div><label htmlFor="q-disc" className="label">Diskon tambahan (Rp)</label><input id="q-disc" name="discount" type="number" min={0} value={discount} onChange={(e) => setDiscount(Math.max(0, Math.floor(Number(e.target.value) || 0)))} className="input w-full text-right tabular-nums" /></div>
        ) : (
          <input type="hidden" name="discount" value="0" />
        )}
        <div><label htmlFor="q-fee" className="label">Ongkir (Rp)</label><input id="q-fee" name="shippingFee" type="number" min={0} value={fee} onChange={(e) => setFee(Math.max(0, Math.floor(Number(e.target.value) || 0)))} className="input w-full text-right tabular-nums" /></div>
        <div><label htmlFor="q-note" className="label">Catatan untuk pelanggan</label><textarea id="q-note" name="note" rows={2} className="input w-full py-2" placeholder="Harga belum termasuk ongkir ke luar kota" /></div>
        <dl className="space-y-1 border-t border-border pt-3 text-sm">
          <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="tabular-nums">{rupiah(gross)}</dd></div>
          {discount > 0 && <div className="flex justify-between"><dt className="text-muted">Diskon</dt><dd className="tabular-nums">−{rupiah(Math.min(discount, gross))}</dd></div>}
          {tax && <div className="flex justify-between"><dt className="text-muted">PPN {tax.rate}%{tax.inclusive ? " (termasuk)" : ""}</dt><dd className="tabular-nums">{rupiah(ppn)}</dd></div>}
          {fee > 0 && <div className="flex justify-between"><dt className="text-muted">Ongkir</dt><dd className="tabular-nums">{rupiah(fee)}</dd></div>}
          <div className="flex justify-between border-t border-rule pt-2 text-base font-semibold"><dt>Total</dt><dd className="tabular-nums">{rupiah(total)}</dd></div>
        </dl>
        <SubmitButton className="btn-primary w-full" icon={<Save aria-hidden className="size-4" />}>Simpan penawaran</SubmitButton>
        <p className="hint">Tersimpan sebagai draft. Kirim ke pelanggan dari halaman berikutnya.</p>
      </aside>
    </ActionForm>
  );
}
