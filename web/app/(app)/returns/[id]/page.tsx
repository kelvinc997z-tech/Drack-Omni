import { Ban, CircleCheck, PackageOpen } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { completeReturnAction, receiveReturnAction, rejectReturnAction } from "@/app/fulfilment-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ReturnBadge } from "@/components/fulfilment/bits";
import { Card, ChannelBadge, PageHeader } from "@/components/ui";
import { getDB } from "@/lib/data";
import { listReturns, orderChannel, RETURN_CONDITION_LABEL } from "@/lib/fulfilment/common";
import { dateTime, rupiah } from "@/lib/format";
import type { ReturnCondition } from "@/lib/types";

export default async function ReturnDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDB();
  const r = listReturns(db).find((x) => x.id === id);
  if (!r) notFound();
  const o = db.orders.find((x) => x.id === r.orderId);
  const ch = o ? orderChannel(db, o) : null;
  const wh = db.warehouses.find((w) => w.id === r.warehouseId);
  const steps = [
    { label: "Diajukan", at: r.createdAt },
    { label: r.status === "rejected" ? "Ditolak" : "Diterima di gudang", at: r.status === "rejected" ? r.closedAt : r.receivedAt },
    ...(r.status === "rejected" ? [] : [{ label: "Selesai, refund dicatat", at: r.closedAt }]),
  ];

  return (
    <>
      <PageHeader
        back={{ href: "/returns", label: "Kembali ke retur" }}
        title={<span className="code text-[24px] md:text-[28px]">{r.number}</span>}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <ReturnBadge status={r.status} />
            {ch && <ChannelBadge channel={ch} />}
            {o && <Link href={`/orders/${o.id}`} className="code text-primary hover:underline">{o.externalOrderId}</Link>}
            <span>{o?.buyerName}</span>
          </span>
        }
      />
      <div className="grid gap-4 md:gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4 md:space-y-5">
          <Card title="Barang" description={`Masuk ke ${wh?.name ?? r.warehouseId} saat diterima`}>
            {r.status === "requested" ? (
              <ActionForm action={receiveReturnAction}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="count" value={r.items.length} />
                <ul className="divide-y divide-border">
                  {r.items.map((i, k) => (
                    <li key={k} className="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_10rem] sm:items-end md:px-5">
                      <div>
                        <p className="font-medium">{i.name} <span className="text-muted">× {i.qty}</span></p>
                        <p className="code text-muted">{i.sku ?? "SKU belum di-mapping (tidak bisa masuk stok)"}</p>
                      </div>
                      <div>
                        <label htmlFor={`cond-${k}`} className="label">Kondisi saat dicek</label>
                        <select id={`cond-${k}`} name={`cond_${k}`} defaultValue={i.condition} className="input w-full">
                          {(Object.keys(RETURN_CONDITION_LABEL) as ReturnCondition[]).map((c) => <option key={c} value={c}>{RETURN_CONDITION_LABEL[c]}</option>)}
                        </select>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-3 md:px-5">
                  <SubmitButton icon={<PackageOpen aria-hidden className="size-4" />}>Terima di gudang</SubmitButton>
                  <span className="text-xs text-muted">Barang layak jual langsung menambah stok dan disinkronkan ke marketplace.</span>
                </div>
              </ActionForm>
            ) : (
              <ul className="divide-y divide-border">
                {r.items.map((i, k) => (
                  <li key={k} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
                    <div>
                      <p className="font-medium">{i.name} <span className="text-muted">× {i.qty}</span></p>
                      <p className="code text-muted">{i.sku ?? "-"}</p>
                    </div>
                    <span className={`text-sm font-medium ${i.condition === "damaged" ? "text-danger" : "text-success"}`}>
                      {RETURN_CONDITION_LABEL[i.condition]}
                      {r.status !== "rejected" && <span className="block text-xs font-normal text-muted">{i.condition === "sellable" && i.sku ? `+${i.qty} ke stok` : "Tidak masuk stok"}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Detail">
            <dl className="grid gap-3 p-4 text-sm sm:grid-cols-2 md:px-5">
              <div><dt className="text-muted">Alasan</dt><dd className="mt-0.5">{r.reason}</dd></div>
              <div><dt className="text-muted">Catatan</dt><dd className="mt-0.5 whitespace-pre-line">{r.note || "-"}</dd></div>
            </dl>
          </Card>
        </div>
        <aside className="min-w-0 space-y-4 md:space-y-5">
          <Card title="Refund">
            <div className="p-4 md:px-5">
              <p className="text-2xl font-semibold tabular-nums">{rupiah(r.refundAmount)}</p>
              {r.status === "received" && (
                <ActionForm action={completeReturnAction} className="mt-4 space-y-3">
                  <input type="hidden" name="id" value={r.id} />
                  <div>
                    <label htmlFor="rf-amount" className="label">Nominal refund final</label>
                    <input id="rf-amount" name="refundAmount" type="number" min={0} inputMode="numeric" defaultValue={r.refundAmount} className="input w-full text-right tabular-nums" />
                  </div>
                  <SubmitButton className="btn-primary w-full" icon={<CircleCheck aria-hidden className="size-4" />}>Selesaikan retur</SubmitButton>
                </ActionForm>
              )}
              {r.status === "requested" && (
                <ActionForm action={rejectReturnAction} confirm="Tolak retur ini? Stok tidak berubah." className="mt-4 space-y-2 border-t border-border pt-4">
                  <input type="hidden" name="id" value={r.id} />
                  <label htmlFor="rj-note" className="label">Alasan penolakan</label>
                  <input id="rj-note" name="note" className="input w-full" />
                  <SubmitButton className="btn-danger w-full" icon={<Ban aria-hidden className="size-4" />}>Tolak retur</SubmitButton>
                </ActionForm>
              )}
            </div>
          </Card>
          <Card title="Riwayat">
            <ol className="space-y-3 p-4 text-sm md:px-5">
              {steps.map((s) => (
                <li key={s.label} className="flex items-start gap-3">
                  <span aria-hidden className={`mt-1.5 size-2.5 shrink-0 rounded-full ${s.at ? "bg-primary" : "border-2 border-border-strong"}`} />
                  <div>
                    <p className={s.at ? "font-medium" : "text-muted"}>{s.label}</p>
                    <p className="text-xs text-muted">{s.at ? dateTime(s.at) : "Belum"}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </aside>
      </div>
    </>
  );
}
