"use client";

import { CircleCheck, Minus, Plus, Printer, ScanBarcode, Search, ShoppingBasket, Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useMemo, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { posCheckoutAction } from "@/app/pos-actions";
import { toast } from "@/components/toaster";
import type { GuardedResult } from "@/lib/auth/guarded-action";
import { number, rupiah } from "@/lib/format";
import { cartTotals, PAYMENT_METHOD_LABEL, PAYMENT_METHODS } from "@/lib/pos/sale";
import type { PaymentMethod } from "@/lib/types";

export type PosProduct = { sku: string; name: string; price: number; category: string; barcode: string; stock: Record<string, number> };

const parseRp = (s: string) => {
  const n = Number(s.replace(/[^\d]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

function PayButton({ disabled, total }: { disabled: boolean; total: number }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={disabled || pending} aria-busy={pending || undefined} className="btn-primary h-14 w-full text-base">
      {pending ? "Memproses…" : `Bayar ${rupiah(total)}`}
    </button>
  );
}

export function PosTerminal({ products, warehouses, defaultWarehouseId, today }: { products: PosProduct[]; warehouses: { id: string; name: string }[]; defaultWarehouseId: string; today: { count: number; total: number } }) {
  const [warehouseId, setWarehouseId] = useState(defaultWarehouseId);
  const [q, setQ] = useState("");
  const [cart, setCart] = useState<{ sku: string; qty: number }[]>([]);
  const [discount, setDiscount] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>("cash");
  const [cash, setCash] = useState("");
  const [customer, setCustomer] = useState("");
  const [done, setDone] = useState<{ id: string; total: number; change: number } | null>(null);
  const search = useRef<HTMLInputElement>(null);

  const bySku = useMemo(() => new Map(products.map((p) => [p.sku, p])), [products]);
  const term = q.trim().toLowerCase();
  const shown = useMemo(
    () => (term ? products.filter((p) => `${p.name} ${p.sku} ${p.barcode} ${p.category}`.toLowerCase().includes(term)) : products).slice(0, 60),
    [products, term],
  );
  const lines = cart.map((c) => ({ ...c, product: bySku.get(c.sku)! })).filter((l) => l.product);
  const totals = cartTotals(lines.map((l) => ({ price: l.product.price, qty: l.qty })), parseRp(discount), parseRp(cash));
  const cashShort = payment === "cash" && parseRp(cash) < totals.total;
  const stockOf = (sku: string) => bySku.get(sku)?.stock[warehouseId] ?? 0;

  const add = (sku: string) => {
    const p = bySku.get(sku);
    if (!p) return;
    const inCart = cart.find((c) => c.sku === sku)?.qty ?? 0;
    if (inCart + 1 > stockOf(sku)) {
      toast(false, `Stok ${p.name} di outlet ini tinggal ${stockOf(sku)}`);
      return;
    }
    setDone(null);
    setCart((c) => (c.some((x) => x.sku === sku) ? c.map((x) => (x.sku === sku ? { ...x, qty: x.qty + 1 } : x)) : [...c, { sku, qty: 1 }]));
  };
  const setQty = (sku: string, qty: number) => {
    const capped = Math.min(Math.max(0, qty), stockOf(sku));
    setCart((c) => (capped <= 0 ? c.filter((x) => x.sku !== sku) : c.map((x) => (x.sku === sku ? { ...x, qty: capped } : x))));
  };
  const reset = () => {
    setCart([]);
    setDiscount("");
    setCash("");
    setCustomer("");
    setPayment("cash");
    search.current?.focus();
  };

  const [, formAction] = useActionState(async (prev: GuardedResult, f: FormData) => {
    const r = await posCheckoutAction(prev, f);
    if (r) toast(r.ok, r.message);
    if (r?.ok && r.id) {
      // Recompute from the submitted form, not from render state captured by this closure.
      const sold = (JSON.parse(String(f.get("lines") ?? "[]")) as { sku: string; qty: number }[]).map((l) => ({ price: bySku.get(l.sku)?.price ?? 0, qty: l.qty }));
      const t = cartTotals(sold, parseRp(String(f.get("discount") ?? "")), parseRp(String(f.get("cashReceived") ?? "")));
      setDone({ id: r.id, total: t.total, change: f.get("payment") === "cash" ? t.change : 0 });
      reset();
    }
    return r;
  }, null);

  const changeWarehouse = (id: string) => {
    setWarehouseId(id);
    // Drop or cap lines the new outlet cannot supply.
    setCart((c) => c.map((x) => ({ ...x, qty: Math.min(x.qty, bySku.get(x.sku)?.stock[id] ?? 0) })).filter((x) => x.qty > 0));
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,26rem)]">
      <section className="card min-w-0" aria-label="Pilih produk">
        <div className="flex flex-wrap items-end gap-3 border-b border-border p-3 md:p-4">
          <div className="min-w-0 flex-1">
            <label htmlFor="pos-q" className="label">Cari atau scan SKU / barcode</label>
            <div className="relative">
              <ScanBarcode aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
              <input
                id="pos-q"
                ref={search}
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  const code = q.trim().toLowerCase();
                  const exact = products.find((p) => p.sku.toLowerCase() === code || (p.barcode && p.barcode.toLowerCase() === code));
                  const pick = exact ?? (shown.length === 1 ? shown[0] : undefined);
                  if (pick) {
                    add(pick.sku);
                    setQ("");
                  } else if (code) toast(false, `Tidak ada produk dengan kode "${q.trim()}"`);
                }}
                placeholder="Ketik nama, SKU, atau scan lalu Enter"
                autoComplete="off"
                className="input w-full pl-10 md:min-h-12 md:text-base"
              />
            </div>
          </div>
          <div className="w-full sm:w-auto">
            <label htmlFor="pos-wh" className="label">Outlet / gudang</label>
            <select id="pos-wh" value={warehouseId} onChange={(e) => changeWarehouse(e.target.value)} className="input w-full sm:w-56 md:min-h-12">
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </div>
        </div>

        {shown.length === 0 ? (
          <p className="flex items-center justify-center gap-2 px-4 py-12 text-sm text-muted">
            <Search aria-hidden className="size-4" /> Tidak ada produk yang cocok dengan &ldquo;{q}&rdquo;.
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3 md:p-4 xl:grid-cols-4">
            {shown.map((p) => {
              const s = p.stock[warehouseId] ?? 0;
              const inCart = cart.find((c) => c.sku === p.sku)?.qty ?? 0;
              return (
                <li key={p.sku}>
                  <button
                    type="button"
                    onClick={() => add(p.sku)}
                    disabled={s - inCart <= 0}
                    aria-label={`Tambah ${p.name}, ${rupiah(p.price)}, stok ${s}`}
                    className="flex h-full min-h-24 w-full flex-col justify-between gap-2 rounded-lg border border-soft-line bg-surface p-3 text-left shadow-[var(--shadow-raise-sm)] transition-shadow duration-150 hover:shadow-[0_0_0_2px_var(--color-primary),var(--shadow-raise-sm)] active:shadow-[var(--shadow-inset-sm)] disabled:opacity-50"
                  >
                    <span className="line-clamp-2 text-sm font-medium">{p.name}</span>
                    <span>
                      <span className="code block text-muted">{p.sku}</span>
                      <span className="mt-0.5 flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold tabular-nums">{rupiah(p.price)}</span>
                        <span className={`text-xs tabular-nums ${s === 0 ? "text-danger" : s <= 5 ? "text-warning" : "text-muted"}`}>{s === 0 ? "Habis" : `Stok ${number(s)}`}</span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <form id="pos-cart" action={formAction} className="card flex min-w-0 scroll-mt-4 flex-col self-start lg:sticky lg:top-4" aria-label="Keranjang">
        <input type="hidden" name="warehouseId" value={warehouseId} />
        <input type="hidden" name="lines" value={JSON.stringify(cart)} />
        <input type="hidden" name="payment" value={payment} />
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5">
          <h2 className="text-[15px] font-semibold">Keranjang</h2>
          <span className="text-xs text-muted">Hari ini: {number(today.count)} transaksi, {rupiah(today.total)}</span>
        </div>

        {done && (
          <div role="status" className="m-4 mb-0 rounded-md bg-success-soft p-3 text-sm text-success">
            <p className="flex items-center gap-2 font-semibold">
              <CircleCheck aria-hidden className="size-4" /> Transaksi selesai: {rupiah(done.total)}
            </p>
            {done.change > 0 && <p className="mt-1">Kembalian {rupiah(done.change)}</p>}
            <Link href={`/pos/receipt/${done.id}`} className="btn mt-2 md:min-h-11">
              <Printer aria-hidden className="size-4" /> Cetak struk
            </Link>
          </div>
        )}

        {lines.length === 0 ? (
          <div className="flex flex-col items-center px-4 py-10 text-center text-sm text-muted">
            <ShoppingBasket aria-hidden className="mb-2 size-6" />
            Keranjang kosong. Ketuk produk atau scan barcode untuk menambah.
          </div>
        ) : (
          <ul className="max-h-[40vh] divide-y divide-border overflow-y-auto">
            {lines.map((l) => (
              <li key={l.sku} className="flex items-center gap-2 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{l.product.name}</p>
                  <p className="text-xs text-muted tabular-nums">{rupiah(l.product.price)} × {l.qty} = {rupiah(l.product.price * l.qty)}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" className="btn btn-icon md:min-h-11 md:min-w-11" onClick={() => setQty(l.sku, l.qty - 1)} aria-label={`Kurangi ${l.product.name}`}>
                    <Minus aria-hidden className="size-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={stockOf(l.sku)}
                    value={l.qty}
                    onChange={(e) => setQty(l.sku, Math.floor(Number(e.target.value) || 0))}
                    aria-label={`Jumlah ${l.product.name}`}
                    className="input w-14 px-1 text-center tabular-nums md:min-h-11"
                  />
                  <button type="button" className="btn btn-icon md:min-h-11 md:min-w-11" onClick={() => setQty(l.sku, l.qty + 1)} disabled={l.qty >= stockOf(l.sku)} aria-label={`Tambah ${l.product.name}`}>
                    <Plus aria-hidden className="size-4" />
                  </button>
                  <button type="button" className="btn-ghost btn-icon md:min-h-11 md:min-w-11" onClick={() => setQty(l.sku, 0)} aria-label={`Hapus ${l.product.name}`}>
                    <Trash2 aria-hidden className="size-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-3 border-t border-border p-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pos-disc" className="label">Diskon (Rp)</label>
              <input id="pos-disc" name="discount" inputMode="numeric" value={discount} onChange={(e) => setDiscount(e.target.value.replace(/[^\d]/g, ""))} placeholder="0" className="input w-full md:min-h-11" />
            </div>
            <div>
              <label htmlFor="pos-cust" className="label">Pelanggan (opsional)</label>
              <input id="pos-cust" name="customer" value={customer} onChange={(e) => setCustomer(e.target.value)} maxLength={60} placeholder="Pelanggan umum" className="input w-full md:min-h-11" />
            </div>
          </div>

          <fieldset>
            <legend className="label">Metode pembayaran</legend>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_METHODS.map((m) => (
                <button key={m} type="button" aria-pressed={payment === m} onClick={() => setPayment(m)} className={`btn h-11 ${payment === m ? "border-primary bg-primary-soft font-semibold text-primary" : ""}`}>
                  {PAYMENT_METHOD_LABEL[m]}
                </button>
              ))}
            </div>
          </fieldset>

          {payment === "cash" && (
            <div>
              <label htmlFor="pos-cash" className="label">Uang diterima (Rp)</label>
              <input id="pos-cash" name="cashReceived" inputMode="numeric" value={cash} onChange={(e) => setCash(e.target.value.replace(/[^\d]/g, ""))} placeholder={String(totals.total)} className="input w-full md:min-h-11" />
              <div className="mt-2 flex flex-wrap gap-2">
                {[totals.total, 50000, 100000, 200000].filter((v, i, a) => v > 0 && v >= totals.total && a.indexOf(v) === i).map((v) => (
                  <button key={v} type="button" className="btn-soft min-h-11 md:min-h-11" onClick={() => setCash(String(v))}>
                    {v === totals.total ? "Uang pas" : rupiah(v)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <dl className="space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="tabular-nums">{rupiah(totals.gross)}</dd></div>
            {totals.discount > 0 && <div className="flex justify-between"><dt className="text-muted">Diskon</dt><dd className="tabular-nums">−{rupiah(totals.discount)}</dd></div>}
            <div className="flex justify-between text-lg font-semibold"><dt>Total</dt><dd className="tabular-nums">{rupiah(totals.total)}</dd></div>
            {payment === "cash" && parseRp(cash) > 0 && (
              <div className={`flex justify-between ${cashShort ? "text-danger" : "text-success"}`}>
                <dt>{cashShort ? "Kurang" : "Kembalian"}</dt>
                <dd className="font-semibold tabular-nums">{rupiah(cashShort ? totals.total - parseRp(cash) : totals.change)}</dd>
              </div>
            )}
          </dl>
          <PayButton disabled={lines.length === 0 || cashShort} total={totals.total} />
          {lines.length > 0 && (
            <button type="button" className="btn-ghost w-full md:min-h-11" onClick={reset}>
              Kosongkan keranjang
            </button>
          )}
        </div>
      </form>

      {/* Phones and portrait tablets: the cart sits below the product grid, so keep the total in reach. */}
      {lines.length > 0 && (
        <a
          href="#pos-cart"
          className="no-print fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 flex min-h-14 items-center justify-between gap-3 rounded-lg bg-primary pr-2 pl-5 text-on-primary shadow-lg md:right-6 md:bottom-6 md:left-[88px] lg:hidden"
        >
          <span className="flex items-center gap-2 text-sm font-medium">
            <ShoppingBasket aria-hidden className="size-5" />
            {number(lines.reduce((a, l) => a + l.qty, 0))} barang
          </span>
          <span className="rounded-md bg-on-primary/15 px-4 py-2 text-base font-semibold tabular-nums">{rupiah(totals.total)}</span>
        </a>
      )}
    </div>
  );
}
