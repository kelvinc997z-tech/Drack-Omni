"use client";

import { Ban, CircleCheck, ClipboardList, FileText, Inbox, Layers, MessageSquareText, PackageCheck, Printer, TriangleAlert, Truck, User, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { bulkOrderAction, setOrderWarehouseAction } from "@/app/actions";
import { createWaveAction } from "@/app/fulfilment-actions";
import type { OrderChannel } from "@/lib/fulfilment/common";
import { dateTime, rupiah } from "@/lib/format";
import type { Order, OrderTag, Warehouse } from "@/lib/types";
import { ActionForm, SubmitButton } from "./action-form";
import { TagList } from "./fulfilment/bits";
import { ChannelBadge, Empty, StatusBadge } from "./ui-client";

export type OrderRow = Order & { storeName: string; channel: OrderChannel | null; warehouseName: string };

const ic = "size-4 shrink-0";

// Below md each <tr> becomes a card laid out with grid areas, so phones keep status,
// total and the next action in view without a horizontal scroll and without duplicate markup.
const CELL = "max-md:border-0 max-md:p-0";

export function OrdersTable({
  rows,
  warehouses,
  emptyTitle,
  emptyHint,
  resetHref,
  toolbar,
  tags = [],
}: {
  toolbar?: React.ReactNode;
  tags?: OrderTag[];
  rows: OrderRow[];
  warehouses: Warehouse[];
  emptyTitle: string;
  emptyHint: string;
  resetHref?: string;
}) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const ids = [...sel].filter((id) => rows.some((r) => r.id === id));
  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const allOn = rows.length > 0 && ids.length === rows.length;
  const someOn = ids.length > 0 && !allOn;
  const printHref = (type: string) => `/orders/print?type=${type}&ids=${ids.join(",")}`;

  return (
    <>
    <div className="card">
      {toolbar && <div className="no-print border-b border-border p-3 md:px-5 md:py-4">{toolbar}</div>}
      <div className="no-print flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-3 py-1.5 md:px-4">
        <label className={`flex min-h-11 items-center gap-2.5 pr-2 text-sm md:min-h-9 ${rows.length ? "" : "pointer-events-none opacity-55"}`}>
          <input
            type="checkbox"
            aria-label="Pilih semua"
            disabled={rows.length === 0}
            checked={allOn}
            ref={(el) => {
              if (el) el.indeterminate = someOn;
            }}
            onChange={() => setSel(allOn ? new Set() : new Set(rows.map((r) => r.id)))}
          />
          <span aria-hidden className="font-medium">{ids.length ? `${ids.length} dipilih` : "Pilih semua"}</span>
        </label>
        <span className="text-xs text-muted">{ids.length ? "Tindakan massal ada di bilah bawah layar." : "Centang pesanan untuk memproses beberapa sekaligus."}</span>
      </div>

      {rows.length === 0 ? (
        <Empty
          icon={<Inbox aria-hidden />}
          title={emptyTitle}
          action={
            resetHref ? (
              <Link href={resetHref} className="btn">
                Hapus filter
              </Link>
            ) : undefined
          }
        >
          {emptyHint}
        </Empty>
      ) : (
        <div className="relative max-lg:overflow-x-auto">
          <table className="table max-md:block">
            <thead className="max-md:hidden">
              <tr>
                <th className="w-10 lg:sticky lg:top-0 lg:z-10"><span className="sr-only">Pilih</span></th>
                <th className="lg:sticky lg:top-0 lg:z-10">Pesanan</th>
                <th className="lg:sticky lg:top-0 lg:z-10">Produk & pembeli</th>
                <th className="num lg:sticky lg:top-0 lg:z-10">Total</th>
                <th className="lg:sticky lg:top-0 lg:z-10">Status</th>
                <th className="lg:sticky lg:top-0 lg:z-10">Pengiriman</th>
                <th className="lg:sticky lg:top-0 lg:z-10">Gudang</th>
              </tr>
            </thead>
            <tbody className="max-md:block">
              {rows.map((o) => {
                const on = sel.has(o.id);
                return (
                  <tr
                    key={o.id}
                    className={`max-md:grid max-md:grid-cols-[2.75rem_minmax(0,1fr)_auto] max-md:gap-x-2 max-md:gap-y-2.5 max-md:border-b max-md:border-border max-md:py-3 max-md:pr-3 max-md:pl-1 max-md:[grid-template-areas:'cb_ord_st'_'cb_items_items'_'cb_ship_tot'_'cb_wh_wh'] max-md:last:border-b-0 ${
                      on ? "bg-primary-soft/60 [&>td]:bg-transparent" : ""
                    }`}
                  >
                    <td className={`${CELL} max-md:[grid-area:cb]`}>
                      <label className="-m-2 flex size-11 items-start justify-center pt-2.5 md:size-auto md:p-2">
                        <input type="checkbox" aria-label={`Pilih ${o.externalOrderId}`} checked={on} onChange={() => toggle(o.id)} />
                      </label>
                    </td>
                    <td className={`${CELL} min-w-0 md:whitespace-nowrap max-md:[grid-area:ord]`}>
                      {o.channel && <ChannelBadge channel={o.channel} />}
                      <div className="mt-1">
                        <Link href={`/orders/${o.id}`} className="code font-medium text-fg hover:text-primary hover:underline">{o.externalOrderId}</Link>
                      </div>
                      <div className="text-xs text-muted">{o.storeName} · {dateTime(o.createdAt)}</div>
                      {((o.tags?.length ?? 0) > 0 || (o.notes?.length ?? 0) > 0) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1 md:whitespace-normal">
                          <TagList ids={o.tags} tags={tags} />
                          {(o.notes?.length ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] text-muted" title={o.notes![o.notes!.length - 1].text}>
                              <MessageSquareText aria-hidden className="size-3" />
                              {o.notes!.length}
                              <span className="sr-only"> catatan</span>
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className={`${CELL} min-w-56 max-md:min-w-0 max-md:[grid-area:items]`}>
                      <ul className="space-y-1">
                        {o.items.map((i, k) => (
                          <li key={k}>
                            <span>{i.name}</span> <span className="whitespace-nowrap text-muted">× {i.qty}</span>
                            {i.sku ? (
                              <div className="code text-muted">{i.sku}</div>
                            ) : (
                              <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-danger">
                                <TriangleAlert aria-hidden className="size-3.5" />
                                SKU belum di-mapping
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                      <div className="mt-1.5 inline-flex items-center gap-1 text-xs text-muted">
                        <User aria-hidden className="size-3.5" />
                        <span className="sr-only">Pembeli:</span>
                        {o.buyerName} · {o.buyerCity}
                      </div>
                    </td>
                    <td className={`${CELL} num max-md:[grid-area:tot] max-md:self-end`}>
                      <div className="font-semibold">{rupiah(o.total)}</div>
                      <div className="text-xs text-muted">ongkir {rupiah(o.shippingFee)}</div>
                    </td>
                    <td className={`${CELL} max-md:[grid-area:st] max-md:text-right`}>
                      <StatusBadge status={o.status} />
                    </td>
                    <td className={`${CELL} min-w-0 text-xs md:whitespace-nowrap max-md:[grid-area:ship]`}>
                      <div className="font-medium text-fg">{o.courier}</div>
                      <div className="code text-muted">{o.trackingNo ?? <span className="font-sans">Resi belum ada</span>}</div>
                    </td>
                    <td className={`${CELL} min-w-0 text-xs max-md:[grid-area:wh]`}>
                      {o.stockDeducted ? (
                        <span className="text-neutral-strong">
                          <span className="text-muted md:sr-only">Gudang: </span>
                          {o.warehouseName}
                        </span>
                      ) : (
                        <ActionForm action={setOrderWarehouseAction} className="flex items-center gap-2">
                          <input type="hidden" name="id" value={o.id} />
                          <label htmlFor={`wh-${o.id}`} className="text-muted md:sr-only">
                            Gudang<span className="sr-only"> untuk {o.externalOrderId}</span>
                          </label>
                          <select
                            id={`wh-${o.id}`}
                            name="warehouseId"
                            defaultValue={o.warehouseId}
                            className="input min-w-0 max-md:flex-1 md:min-h-8 md:w-36 md:text-xs"
                            onChange={(e) => e.currentTarget.form?.requestSubmit()}
                          >
                            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                          </select>
                        </ActionForm>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

    </div>
      {/* Spacer so the floating bar never covers the last rows. */}
      {ids.length > 0 && <div aria-hidden className="h-20 md:h-16" />}
      {ids.length > 0 && (
        <div
          role="region"
          aria-label="Tindakan massal"
          className="no-print fixed inset-x-2 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 animate-[bar-in_180ms_var(--ease-out)] md:inset-x-auto md:bottom-5 md:left-[calc(50%+2rem)] md:w-max md:max-w-[calc(100vw-7rem)] md:-translate-x-1/2 lg:left-[calc(50%+7.5rem)] lg:max-w-[calc(100vw-18rem)]"
        >
          <ActionForm action={bulkOrderAction} id="bulk" className="rounded-xl border border-glass-line glass-strong p-2 shadow-[0_0_0_1px_var(--color-glass-edge),var(--shadow-lg)]">
            {ids.map((id) => <input key={id} type="hidden" name="ids" value={id} />)}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 pr-1 max-md:w-full max-md:justify-between">
                <span className="pl-2 text-sm font-semibold tabular-nums" aria-live="polite">{ids.length} pesanan dipilih</span>
                <button type="button" onClick={() => setSel(new Set())} className="btn-ghost btn-icon" aria-label="Hapus pilihan">
                  <X aria-hidden className={ic} />
                </button>
              </div>
              <div className="flex gap-2 max-md:-mx-2 max-md:w-[calc(100%+1rem)] max-md:overflow-x-auto max-md:px-2 max-md:pb-0.5">
                <SubmitButton name="op" value="process" className="btn-primary" icon={<Truck aria-hidden className={ic} />}>Atur pengiriman</SubmitButton>
                <SubmitButton name="op" value="ship" className="btn" icon={<PackageCheck aria-hidden className={ic} />}>Sudah diserahkan ke kurir</SubmitButton>
                <SubmitButton name="op" value="complete" className="btn" icon={<CircleCheck aria-hidden className={ic} />}>Tandai selesai</SubmitButton>
                <a className="btn" href={printHref("label")} target="_blank" rel="noopener">
                  <Printer aria-hidden className={ic} />
                  Cetak label
                </a>
                <a className="btn" href={printHref("picking")} target="_blank" rel="noopener">
                  <ClipboardList aria-hidden className={ic} />
                  Picking list
                </a>
                <a className="btn" href={printHref("invoice")} target="_blank" rel="noopener">
                  <FileText aria-hidden className={ic} />
                  Invoice
                </a>
                <button type="submit" form="wave" className="btn">
                  <Layers aria-hidden className={ic} />
                  Buat wave
                </button>
                <span aria-hidden className="mx-0.5 w-px self-stretch bg-border" />
                <SubmitButton name="op" value="cancel" className="btn-danger" icon={<Ban aria-hidden className={ic} />}>Batalkan</SubmitButton>
              </div>
            </div>
          </ActionForm>
          {/* Separate form so "Buat wave" posts the selection to the wave action (forms cannot nest). */}
          <ActionForm action={createWaveAction} id="wave" className="hidden">
            {ids.map((id) => <input key={id} type="hidden" name="ids" value={id} />)}
          </ActionForm>
        </div>
      )}
    </>
  );
}
