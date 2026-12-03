import Link from "next/link";
import type { ReactNode } from "react";
import { recordDropshipShipmentAction } from "@/app/stock-pro-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Empty, StatusBadge } from "@/components/ui";
import { number } from "@/lib/format";
import { dropshipOrders } from "@/lib/inventory/dropship";
import type { DB, PurchaseOrder } from "@/lib/types";

/** Orders of a dropship PO with the resi form per order (PO page and Dropship page). */
export function DropshipOrders({ db, po, canRecord, className = "", icon, linkToPo = false }: { db: DB; po: PurchaseOrder; canRecord: boolean; className?: string; icon?: ReactNode; linkToPo?: boolean }) {
  const rows = dropshipOrders(db, po);
  const placed = po.status === "ordered" || po.status === "partial";
  return (
    <Card
      icon={icon}
      className={className}
      title={`Pesanan dropship · ${po.number}`}
      description={po.status === "draft" ? "Pesanan baru masuk ke draft ini. Pesan ke pemasok, lalu catat resi setelah pemasok mengirim." : placed ? "Catat resi dari pemasok per pesanan. Stok gudang tidak berubah." : "PO ini sudah selesai atau dibatalkan."}
      actions={linkToPo ? <Link href={`/purchasing/${po.id}`} className="inline-flex min-h-11 items-center text-sm text-primary hover:underline md:min-h-8">Buka PO</Link> : undefined}
    >
      {rows.length === 0 ? (
        <Empty title="Belum ada pesanan">Pesanan berisi produk dropship dari pemasok ini akan masuk ke sini saat dibayar.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Pesanan</th><th>Barang</th><th>Pembeli</th><th>Pengiriman</th></tr></thead>
            <tbody>
              {rows.map(({ id, order, lines, shipment }) => (
                <tr key={id}>
                  <td className="whitespace-nowrap">
                    {order ? <Link href={`/orders/${order.id}`} className="code text-primary hover:underline">{order.externalOrderId}</Link> : <span className="text-muted">Pesanan dihapus</span>}
                    {order && <div className="mt-1"><StatusBadge status={order.status} /></div>}
                  </td>
                  <td className="text-xs">{lines.map((l) => <div key={l.sku}><span className="code">{l.sku}</span> × {number(l.qty)}</div>)}</td>
                  <td className="text-xs">{order ? `${order.buyerName}, ${order.buyerCity}` : "-"}<div className="text-muted">{order?.courier}</div></td>
                  <td className="min-w-64">
                    {shipment ? (
                      <span className="text-sm"><span className="tag bg-success-soft text-success">Dikirim pemasok</span> <span className="code">{shipment.trackingNo}</span>{shipment.courier ? ` · ${shipment.courier}` : ""}</span>
                    ) : canRecord && placed && order && order.status !== "cancelled" ? (
                      <ActionForm action={recordDropshipShipmentAction} inlineError className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="poId" value={po.id} />
                        <input type="hidden" name="orderId" value={id} />
                        <div>
                          <label htmlFor={`trk-${id}`} className="label">No. resi</label>
                          <input id={`trk-${id}`} name="trackingNo" required autoComplete="off" defaultValue={order.trackingNo ?? ""} className="input w-40 font-mono uppercase" />
                        </div>
                        <div>
                          <label htmlFor={`cr-${id}`} className="label">Kurir</label>
                          <input id={`cr-${id}`} name="courier" defaultValue={order.courier} className="input w-28" />
                        </div>
                        <SubmitButton className="btn btn-sm">Catat resi</SubmitButton>
                      </ActionForm>
                    ) : (
                      <span className="text-xs text-muted">{po.status === "draft" ? "Pesan PO dulu" : "Belum dikirim"}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
