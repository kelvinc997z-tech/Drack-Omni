import { CircleCheck, ScanBarcode, Trash2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { completeWaveAction, deleteWaveAction, togglePickLineAction } from "@/app/fulfilment-actions";
import { PrintButton } from "@/components/fulfilment/print-button";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { getDB } from "@/lib/data";
import { listWaves } from "@/lib/fulfilment/common";
import { pickList, waveProgress } from "@/lib/fulfilment/waves";
import { dateTime } from "@/lib/format";
import { fefoPlan, isTracked } from "@/lib/inventory/lots";

/** FEFO suggestion for a lot-tracked pick line: which lots to take, earliest expiry first. */
function FefoHint({ plan }: { plan: ReturnType<typeof fefoPlan> }) {
  return (
    <div className="mt-1 text-xs">
      <span className="font-semibold">Ambil (FEFO): </span>
      {plan.picks.map((p) => `${p.lotNo} × ${p.qty}${p.expiry ? ` (exp ${p.expiry})` : ""}`).join(", ") || "tidak ada lot layak jual"}
      {plan.short > 0 && <span className="text-danger"> · kurang {plan.short} dari lot layak jual</span>}
    </div>
  );
}

export default async function WaveDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDB();
  const w = listWaves(db).find((x) => x.id === id);
  if (!w) notFound();
  const groups = pickList(db, w.orderIds);
  const p = waveProgress(db, w);
  const open = w.status === "open";
  const orders = w.orderIds.map((oid) => db.orders.find((o) => o.id === oid)).filter((o) => !!o);
  const hasBins = groups.some((g) => g.lines.some((l) => l.bin));

  return (
    <>
      <PageHeader
        back={{ href: "/packing/waves", label: "Kembali ke wave" }}
        title={<span className="code text-[24px] md:text-[28px]">{w.number}</span>}
        subtitle={`${orders.length} pesanan · ${p.units} unit · dibuat ${dateTime(w.createdAt)}${w.pickedAt ? ` · selesai diambil ${dateTime(w.pickedAt)}` : ""}`}
        actions={
          <>
            <PrintButton className="btn" label="Cetak pick list" />
            {open ? (
              <ActionForm action={completeWaveAction}>
                <input type="hidden" name="id" value={w.id} />
                <SubmitButton icon={<CircleCheck aria-hidden className="size-4" />}>Tandai semua sudah diambil</SubmitButton>
              </ActionForm>
            ) : (
              <Link href="/packing" className="btn-primary">
                <ScanBarcode aria-hidden className="size-4" />
                Lanjut packing
              </Link>
            )}
          </>
        }
      />

      <div className="grid gap-4 md:gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4 md:space-y-5">
          {groups.map((g) => (
            <Card key={g.warehouseId} title={`Pick list · ${g.warehouseName}`} description={hasBins ? "Urut lokasi rak, lalu SKU" : "Urut SKU (lokasi rak belum diatur)"}>
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr><th className="w-14"><span className="sr-only">Sudah diambil</span></th><th>Rak</th><th>SKU</th><th>Produk</th><th className="num">Qty</th></tr>
                  </thead>
                  <tbody>
                    {g.lines.map((l) => {
                      const done = w.pickedLines.includes(l.key);
                      return (
                        <tr key={l.key} className={done ? "bg-success-soft/50 [&>td]:bg-transparent" : ""}>
                          <td>
                            {open ? (
                              <ActionForm action={togglePickLineAction}>
                                <input type="hidden" name="id" value={w.id} />
                                <input type="hidden" name="key" value={l.key} />
                                <button type="submit" aria-pressed={done} aria-label={`${done ? "Batal tandai" : "Tandai"} ${l.sku ?? l.name} sudah diambil`} className={`grid size-11 place-items-center rounded-md border-2 ${done ? "border-success bg-success text-on-success" : "border-border-strong text-transparent hover:border-primary"}`}>
                                  <CircleCheck aria-hidden className="size-4" />
                                </button>
                              </ActionForm>
                            ) : (
                              <CircleCheck aria-label="Sudah diambil" className="size-5 text-success" />
                            )}
                          </td>
                          <td className="code whitespace-nowrap">{l.bin ?? <span className="font-sans text-muted">-</span>}</td>
                          <td className="code whitespace-nowrap">{l.sku ?? <span className="font-sans text-danger">Belum di-mapping</span>}</td>
                          <td className="min-w-48">{l.name}<div className="text-xs text-muted">{l.orders.length} pesanan</div>{l.sku && isTracked(db, l.sku) && <FefoHint plan={fefoPlan(db, l.sku, g.warehouseId, l.qty)} />}</td>
                          <td className="num text-lg font-bold">{l.qty}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
          {groups.length === 0 && <Card><p className="p-6 text-sm text-muted">Pesanan di wave ini sudah dibatalkan atau dihapus.</p></Card>}
        </div>
        <aside className="no-print min-w-0 space-y-4 md:space-y-5">
          <Card title="Pesanan di wave">
            <ul className="divide-y divide-border">
              {orders.map((o) => (
                <li key={o.id}>
                  <Link href={`/orders/${o.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2 md:px-5">
                    <span className="min-w-0 flex-1">
                      <span className="code block truncate font-medium">{o.externalOrderId}</span>
                      <span className="block truncate text-xs text-muted">{o.buyerName}{o.packedAt ? " · sudah dipacking" : ""}</span>
                    </span>
                    <StatusBadge status={o.status} />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          <ActionForm action={deleteWaveAction} confirm="Hapus wave ini? Pesanan tidak berubah dan bisa masuk wave baru.">
            <input type="hidden" name="id" value={w.id} />
            <SubmitButton className="btn-ghost w-full" icon={<Trash2 aria-hidden className="size-4" />}>Hapus wave</SubmitButton>
          </ActionForm>
        </aside>
      </div>
    </>
  );
}
