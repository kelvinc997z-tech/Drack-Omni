import { Check, CircleDollarSign, FileText, MapPin, MessageCircle, Phone, Printer, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addOrderNoteAction, createTagAction, deleteOrderNoteAction, deleteTagAction, markManualPaidAction, toggleOrderTagAction } from "@/app/fulfilment-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ReturnBadge, TAG_TONE, TagChip } from "@/components/fulfilment/bits";
import { OrderBilling, OrderCustomerLink, OrderLineExtras, OrderSubtotalRows } from "@/components/sales/order-extras";
import { Card, ChannelBadge, PageHeader, StatusBadge } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { isManual, listReturns, listTags, orderChannel, orderStoreName, PAYMENT_LABEL, TAG_COLOR_LABEL, TAG_COLORS } from "@/lib/fulfilment/common";
import { dateTime, rupiah } from "@/lib/format";

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { role } = await requireAccess("orders.view");
  const db = await getDB();
  const o = db.orders.find((x) => x.id === id);
  if (!o) notFound();
  const channel = orderChannel(db, o);
  const tags = listTags(db);
  const returns = listReturns(db).filter((r) => r.orderId === o.id);
  const manual = isManual(o);
  const mayProcess = can(role, "orders.process");
  const mayNote = can(role, "orders.note");
  const warehouse = db.warehouses.find((w) => w.id === o.warehouseId);
  const returnable = o.status === "shipped" || o.status === "completed";
  const payment = manual ? PAYMENT_LABEL[o.paymentStatus ?? "unpaid"] : o.status === "unpaid" ? "Menunggu pembayaran di marketplace" : o.status === "cancelled" ? "Dibatalkan" : "Dibayar via marketplace";
  const wa = o.buyerPhone ? o.buyerPhone.replace(/\D/g, "").replace(/^0/, "62") : "";

  return (
    <>
      <PageHeader
        back={{ href: "/orders?status=all", label: "Kembali ke pesanan" }}
        title={<span className="code text-[24px] md:text-[28px]">{o.externalOrderId}</span>}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            {channel && <ChannelBadge channel={channel} />}
            <span>{orderStoreName(db, o)} · {dateTime(o.createdAt)}</span>
          </span>
        }
        actions={
          <>
            {mayProcess && manual && o.status === "unpaid" && (
              <ActionForm action={markManualPaidAction}>
                <input type="hidden" name="id" value={o.id} />
                <SubmitButton icon={<CircleDollarSign aria-hidden className="size-4" />}>Tandai lunas</SubmitButton>
              </ActionForm>
            )}
            <a className="btn" href={`/orders/print?type=invoice&ids=${o.id}`} target="_blank" rel="noopener">
              <FileText aria-hidden className="size-4" />
              Invoice
            </a>
            <a className="btn" href={`/orders/print?type=label&ids=${o.id}`} target="_blank" rel="noopener">
              <Printer aria-hidden className="size-4" />
              Label
            </a>
            {returnable && mayNote && (
              <Link className="btn" href={`/returns/new?order=${o.id}`}>
                <Undo2 aria-hidden className="size-4" />
                Ajukan retur
              </Link>
            )}
          </>
        }
      />

      <div className="grid gap-4 md:gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4 md:space-y-5">
          <Card title="Produk">
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Produk</th><th className="num">Qty</th><th className="num">Harga</th><th className="num">Jumlah</th></tr></thead>
                <tbody>
                  {o.items.map((i, k) => (
                    <tr key={k}>
                      <td><div className="font-medium">{i.name}</div><div className="code text-muted">{i.sku ?? "SKU belum di-mapping"}</div><OrderLineExtras db={db} o={o} line={k} role={role} /></td>
                      <td className="num">{i.qty}</td>
                      <td className="num">{rupiah(i.price)}</td>
                      <td className="num">{rupiah(i.qty * i.price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="ml-auto max-w-xs space-y-1 px-4 py-4 text-sm md:px-5">
              <OrderSubtotalRows o={o} />
              <div className="flex justify-between"><dt className="text-muted">Ongkir</dt><dd className="tabular-nums">{rupiah(o.shippingFee)}</dd></div>
              {o.platformFee > 0 && <div className="flex justify-between"><dt className="text-muted">Biaya platform</dt><dd className="tabular-nums">−{rupiah(o.platformFee)}</dd></div>}
              <div className="flex justify-between border-t border-border pt-1.5 font-semibold"><dt>Total dibayar pembeli</dt><dd className="tabular-nums">{rupiah(o.total)}</dd></div>
            </dl>
          </Card>

          <Card title="Catatan internal" description="Hanya terlihat oleh tim, tidak dikirim ke pembeli">
            {(o.notes ?? []).length === 0 ? (
              <p className="px-4 pt-4 text-sm text-muted md:px-5">Belum ada catatan. Tulis instruksi packing, permintaan pembeli, atau info pembayaran.</p>
            ) : (
              <ul className="divide-y divide-border">
                {(o.notes ?? []).map((n) => (
                  <li key={n.id} className="flex items-start gap-3 px-4 py-3 md:px-5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm whitespace-pre-line">{n.text}</p>
                      <p className="mt-0.5 text-xs text-muted">{n.author} · {dateTime(n.at)}</p>
                    </div>
                    <ActionForm action={deleteOrderNoteAction} confirm="Hapus catatan ini?">
                      <input type="hidden" name="id" value={o.id} />
                      <input type="hidden" name="noteId" value={n.id} />
                      <SubmitButton className="btn-ghost btn-icon btn-sm" aria-label="Hapus catatan" icon={<Trash2 aria-hidden className="size-4" />}>{null}</SubmitButton>
                    </ActionForm>
                  </li>
                ))}
              </ul>
            )}
            <ActionForm action={addOrderNoteAction} inlineError className="flex flex-col gap-2 p-4 sm:flex-row sm:items-end md:px-5">
              <input type="hidden" name="id" value={o.id} />
              <div className="min-w-0 flex-1">
                <label htmlFor="note-text" className="label">Catatan baru</label>
                <textarea id="note-text" name="text" required maxLength={1000} rows={2} className="input w-full py-2" />
              </div>
              <SubmitButton className="btn-soft">Tambah catatan</SubmitButton>
            </ActionForm>
          </Card>

          {returns.length > 0 && (
            <Card title="Retur">
              <ul className="divide-y divide-border">
                {returns.map((r) => (
                  <li key={r.id}>
                    <Link href={`/returns/${r.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-surface-2 md:px-5">
                      <span className="code font-medium">{r.number}</span>
                      <ReturnBadge status={r.status} />
                      <span className="flex-1 text-sm text-muted">{r.reason}</span>
                      <span className="text-sm tabular-nums">{rupiah(r.refundAmount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <aside className="min-w-0 space-y-4 md:space-y-5">
          <Card title="Status">
            <dl className="space-y-3 p-4 text-sm md:px-5">
              <div className="flex items-center justify-between gap-3"><dt className="text-muted">Status</dt><dd><StatusBadge status={o.status} /></dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Pembayaran</dt><dd className="text-right">{payment}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Kurir</dt><dd className="text-right">{o.courier}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Resi</dt><dd className="code text-right">{o.trackingNo ?? <span className="font-sans text-muted">Belum ada</span>}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Gudang</dt><dd className="text-right">{warehouse?.name ?? o.warehouseId}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Packing</dt><dd className="text-right">{o.packedAt ? `Terverifikasi ${dateTime(o.packedAt)}` : "Belum"}</dd></div>
            </dl>
          </Card>

          <Card title="Pembeli">
            <div className="space-y-2 p-4 text-sm md:px-5">
              <p className="font-semibold">{o.buyerName}</p>
              <OrderCustomerLink db={db} o={o} role={role} />
              {o.buyerPhone && (
                <p className="flex flex-wrap items-center gap-2">
                  <Phone aria-hidden className="size-4 text-muted" />
                  <a href={`tel:${o.buyerPhone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-11 items-center text-primary hover:underline md:min-h-0">{o.buyerPhone}</a>
                  <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="btn-soft btn-sm">
                    <MessageCircle aria-hidden className="size-4" />
                    WhatsApp
                  </a>
                </p>
              )}
              <p className="flex items-start gap-2"><MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" /><span>{o.buyerAddress ? `${o.buyerAddress}, ` : ""}{o.buyerCity}</span></p>
            </div>
          </Card>

          <OrderBilling db={db} o={o} role={role} />

          <Card title="Tag" description="Klik untuk memasang atau melepas">
            <ul className="flex flex-wrap gap-2 p-4 md:px-5">
              {tags.map((t) => {
                const on = (o.tags ?? []).includes(t.id);
                return (
                  <li key={t.id}>
                    <ActionForm action={toggleOrderTagAction}>
                      <input type="hidden" name="id" value={o.id} />
                      <input type="hidden" name="tagId" value={t.id} />
                      <button
                        type="submit"
                        aria-pressed={on}
                        className={`inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors md:min-h-9 ${on ? `border-transparent ${TAG_TONE[t.color]}` : "border-border text-muted hover:border-border-strong hover:text-fg"}`}
                      >
                        {on && <Check aria-hidden className="size-3.5" strokeWidth={2.5} />}
                        {t.name}
                        <span className="sr-only">{on ? " (terpasang)" : ""}</span>
                      </button>
                    </ActionForm>
                  </li>
                );
              })}
              {tags.length === 0 && <li className="text-sm text-muted">Belum ada tag. Buat tag pertama di bawah.</li>}
            </ul>
            {mayProcess && (
            <details className="border-t border-border px-4 py-3 md:px-5">
              <summary className="cursor-pointer py-3 text-sm font-medium text-primary md:py-1">Kelola tag</summary>
              <ActionForm action={createTagAction} inlineError className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <input type="hidden" name="id" value={o.id} />
                <div className="col-span-2">
                  <label htmlFor="tag-name" className="label">Tag baru</label>
                  <input id="tag-name" name="name" required maxLength={24} placeholder="mis. Grosir" className="input w-full" />
                </div>
                <div>
                  <label htmlFor="tag-color" className="sr-only">Warna</label>
                  <select id="tag-color" name="color" defaultValue="primary" className="input w-full">
                    {TAG_COLORS.map((c) => <option key={c} value={c}>{TAG_COLOR_LABEL[c]}</option>)}
                  </select>
                </div>
                <SubmitButton className="btn-soft">Buat & pasang</SubmitButton>
              </ActionForm>
              {tags.length > 0 && (
                <ul className="mt-3 space-y-1">
                  {tags.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-2">
                      <TagChip tag={t} />
                      <ActionForm action={deleteTagAction} confirm={`Hapus tag "${t.name}" dari semua pesanan?`}>
                        <input type="hidden" name="tagId" value={t.id} />
                        <SubmitButton className="btn-ghost btn-sm" aria-label={`Hapus tag ${t.name}`}>Hapus</SubmitButton>
                      </ActionForm>
                    </li>
                  ))}
                </ul>
              )}
            </details>
            )}
          </Card>
        </aside>
      </div>
    </>
  );
}
