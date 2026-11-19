"use client";

import { Plus, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { createManualOrderAction } from "@/app/fulfilment-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PAYMENT_LABEL, SALES_CHANNEL_LABEL } from "@/lib/fulfilment/common";
import { number, rupiah } from "@/lib/format";
import type { ManualSalesChannel, OrderTag, PaymentStatus, Warehouse } from "@/lib/types";
import { TagChip } from "./bits";

export type ProductOption = { sku: string; name: string; price: number; free: Record<string, number> };

type Line = { key: number; sku: string; qty: number; price: number };

const COURIERS = ["JNE Reguler", "J&T Express", "SiCepat", "AnterAja", "SPX Express", "GoSend", "GrabExpress", "Kurir toko", "Ambil sendiri"];

export function ManualOrderForm({ products, warehouses, tags, defaultWarehouseId }: { products: ProductOption[]; warehouses: Warehouse[]; tags: OrderTag[]; defaultWarehouseId: string }) {
  const [lines, setLines] = useState<Line[]>([{ key: 1, sku: "", qty: 1, price: 0 }]);
  const [wh, setWh] = useState(defaultWarehouseId);
  const [fee, setFee] = useState(0);
  const [pay, setPay] = useState<PaymentStatus>("paid");
  const subtotal = lines.reduce((a, l) => a + (l.sku ? l.qty * l.price : 0), 0);
  const set = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  return (
    <ActionForm action={createManualOrderAction} inlineError className="grid gap-4 md:gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-4 md:space-y-5">
        <section className="card p-4 md:p-5">
          <h2 className="text-[15px] font-semibold">Pembeli</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="mo-name" className="label">Nama pembeli</label>
              <input id="mo-name" name="buyerName" required autoComplete="off" className="input w-full" />
            </div>
            <div>
              <label htmlFor="mo-phone" className="label">No. HP / WhatsApp</label>
              <input id="mo-phone" name="buyerPhone" type="tel" inputMode="tel" placeholder="0812-…" className="input w-full" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="mo-addr" className="label">Alamat</label>
              <textarea id="mo-addr" name="buyerAddress" rows={2} className="input w-full py-2" />
            </div>
            <div>
              <label htmlFor="mo-city" className="label">Kota</label>
              <input id="mo-city" name="buyerCity" className="input w-full" />
            </div>
            <div>
              <label htmlFor="mo-src" className="label">Sumber penjualan</label>
              <select id="mo-src" name="salesChannel" defaultValue="whatsapp" className="input w-full">
                {(Object.keys(SALES_CHANNEL_LABEL) as ManualSalesChannel[]).map((c) => <option key={c} value={c}>{SALES_CHANNEL_LABEL[c]}</option>)}
              </select>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3.5 md:px-5">
            <div>
              <h2 className="text-[15px] font-semibold">Produk</h2>
              <p className="mt-0.5 text-xs text-muted">Stok dipesan dari gudang yang dipilih saat pesanan lunas atau COD.</p>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="mo-wh" className="text-sm text-muted">Gudang</label>
              <select id="mo-wh" name="warehouseId" value={wh} onChange={(e) => setWh(e.target.value)} className="input w-44">
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
          </div>
          <ul className="divide-y divide-border">
            {lines.map((l, i) => {
              const p = products.find((x) => x.sku === l.sku);
              const free = p ? p.free[wh] ?? 0 : null;
              const short = free !== null && pay !== "unpaid" && lines.filter((x) => x.sku === l.sku).reduce((a, x) => a + x.qty, 0) > free;
              return (
                <li key={l.key} className="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_6rem_9rem_auto] sm:items-end md:px-5">
                  <div className="min-w-0">
                    <label htmlFor={`mo-sku-${l.key}`} className="label">Produk {lines.length > 1 ? i + 1 : ""}</label>
                    <select
                      id={`mo-sku-${l.key}`}
                      name="sku"
                      value={l.sku}
                      required={i === 0}
                      onChange={(e) => set(l.key, { sku: e.target.value, price: products.find((x) => x.sku === e.target.value)?.price ?? 0 })}
                      className="input w-full"
                    >
                      <option value="">Pilih SKU…</option>
                      {products.map((x) => <option key={x.sku} value={x.sku}>{x.sku} · {x.name}</option>)}
                    </select>
                    {free !== null && (
                      <p className={`mt-1 text-xs ${short ? "font-medium text-danger" : "text-muted"}`}>
                        Tersedia di gudang ini: {number(free)}{short ? ". Stok tidak cukup." : ""}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor={`mo-qty-${l.key}`} className="label">Jumlah</label>
                    <input id={`mo-qty-${l.key}`} name="qty" type="number" min={1} inputMode="numeric" value={l.qty} onChange={(e) => set(l.key, { qty: Math.max(1, Math.floor(Number(e.target.value) || 1)) })} className="input w-full text-right tabular-nums" />
                  </div>
                  <div>
                    <label htmlFor={`mo-price-${l.key}`} className="label">Harga satuan</label>
                    <input id={`mo-price-${l.key}`} name="price" type="number" min={0} inputMode="numeric" value={l.price} onChange={(e) => set(l.key, { price: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} className="input w-full text-right tabular-nums" />
                  </div>
                  <button
                    type="button"
                    className="btn-ghost btn-icon justify-self-end"
                    aria-label={`Hapus produk ${i + 1}`}
                    disabled={lines.length === 1}
                    onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                  >
                    <Trash2 aria-hidden className="size-4" />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="border-t border-border px-4 py-3 md:px-5">
            <button type="button" className="btn-soft" onClick={() => setLines((ls) => [...ls, { key: Math.max(...ls.map((x) => x.key)) + 1, sku: "", qty: 1, price: 0 }])}>
              <Plus aria-hidden className="size-4" />
              Tambah produk
            </button>
          </div>
        </section>
      </div>

      <aside className="min-w-0 space-y-4 md:space-y-5">
        <section className="card p-4 md:p-5">
          <h2 className="text-[15px] font-semibold">Pengiriman & pembayaran</h2>
          <div className="mt-4 space-y-3">
            <div>
              <label htmlFor="mo-courier" className="label">Kurir</label>
              <input id="mo-courier" name="courier" list="mo-couriers" defaultValue="JNE Reguler" className="input w-full" />
              <datalist id="mo-couriers">{COURIERS.map((c) => <option key={c} value={c} />)}</datalist>
            </div>
            <div>
              <label htmlFor="mo-fee" className="label">Ongkir</label>
              <input id="mo-fee" name="shippingFee" type="number" min={0} inputMode="numeric" value={fee} onChange={(e) => setFee(Math.max(0, Math.floor(Number(e.target.value) || 0)))} className="input w-full text-right tabular-nums" />
            </div>
            <fieldset>
              <legend className="label">Status pembayaran</legend>
              <div className="space-y-1">
                {(Object.keys(PAYMENT_LABEL) as PaymentStatus[]).map((p) => (
                  <label key={p} className="flex min-h-11 items-center gap-2.5 rounded-md px-2 text-sm hover:bg-surface-2 md:min-h-9">
                    <input type="radio" name="paymentStatus" value={p} checked={pay === p} onChange={() => setPay(p)} />
                    {PAYMENT_LABEL[p]}
                  </label>
                ))}
              </div>
              <p className="hint mt-1">{pay === "unpaid" ? "Stok belum dipesan. Tandai lunas dari detail pesanan setelah transfer masuk." : "Stok langsung dipesan dan pesanan masuk Perlu Diproses."}</p>
            </fieldset>
            {tags.length > 0 && (
              <fieldset>
                <legend className="label">Tag</legend>
                <div className="flex flex-wrap gap-2">
                  {tags.map((t) => (
                    <label key={t.id} className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border-strong px-2.5 text-sm has-checked:border-primary has-checked:bg-primary-soft">
                      <input type="checkbox" name="tags" value={t.id} className="size-3.5" />
                      <TagChip tag={t} className="bg-transparent! px-0!" />
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <div>
              <label htmlFor="mo-note" className="label">Catatan internal</label>
              <textarea id="mo-note" name="note" rows={2} placeholder="Tidak terlihat oleh pembeli" className="input w-full py-2" />
            </div>
          </div>
        </section>
        <section className="card p-4 md:p-5">
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="tabular-nums">{rupiah(subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Ongkir</dt><dd className="tabular-nums">{rupiah(fee)}</dd></div>
            <div className="flex justify-between border-t border-border pt-2 text-base font-semibold"><dt>Total</dt><dd className="tabular-nums">{rupiah(subtotal + fee)}</dd></div>
          </dl>
          <SubmitButton className="btn-primary mt-4 w-full" icon={<Save aria-hidden className="size-4" />}>Simpan pesanan</SubmitButton>
        </section>
      </aside>
    </ActionForm>
  );
}
