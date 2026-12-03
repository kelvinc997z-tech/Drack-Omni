import { ClipboardList, History, Package, Printer, Trash2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addRepairPartAction, removeRepairPartAction, setRepairStatusAction, updateRepairAction } from "@/app/sales-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { HowItWorks } from "@/components/how-it-works";
import { Tag } from "@/components/sales/bits";
import { Stepper } from "@/components/stepper";
import { Card, Empty, PageHeader, ProductCell } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { dateOnly, dateTime, number, rupiah } from "@/lib/format";
import { displayPhone, maskPhone } from "@/lib/sales/customers";
import { salesList } from "@/lib/sales/store";
import { NEXT_STATUS, partsEditable, REPAIR_FLOW, REPAIR_STATUS_LABEL, REPAIR_STATUS_TONE, repairCharges } from "@/lib/service/repairs";

export const metadata = { title: "Servis | Drack Omni" };

const STEPS = [
  { label: "Diterima", hint: "Barang dan keluhan dicatat. Cetak struk servis untuk pelanggan." },
  { label: "Diagnosis", hint: "Cek kerusakan, tulis temuan dan biaya jasa." },
  { label: "Tunggu suku cadang", hint: "Gudang menyiapkan suku cadang; stok dicek saat ditambahkan." },
  { label: "Selesai", hint: "Suku cadang dipotong dari stok, faktur jasa dibuat bila ada biaya." },
  { label: "Diserahkan", hint: "Barang diserahkan kembali ke pelanggan." },
];

const ACTION_LABEL: Record<string, string> = { diagnosis: "Diagnosis", waiting_parts: "Tunggu suku cadang", repaired: "Tandai selesai diperbaiki", returned: "Serahkan ke pelanggan", rejected: "Tolak servis" };

export default async function RepairDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { role } = await requireAccess("repairs.view");
  const db = await getDB();
  const t = salesList(db, "repairs").find((x) => x.id === id);
  if (!t) notFound();
  const manage = can(role, "repairs.manage");
  const parts = can(role, "repairs.parts") && partsEditable(t);
  const full = can(role, "customers.view");
  const ch = repairCharges(db, t);
  const at = t.status === "rejected" ? Math.max(0, REPAIR_FLOW.indexOf(t.history.at(-2)?.status ?? "received")) : REPAIR_FLOW.indexOf(t.status);
  const origin = t.orderId ? db.orders.find((o) => o.id === t.orderId) : undefined;
  const physical = db.products.filter((p) => !p.bundle?.length);
  const free = (sku: string) => { const r = db.stock.find((s) => s.sku === sku && s.warehouseId === t.warehouseId); return r ? Math.max(0, r.onHand - r.reserved) : 0; };
  const wh = db.warehouses.find((w) => w.id === t.warehouseId);

  return (
    <>
      <PageHeader
        title={<span className="font-mono">{t.number}</span>}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <Tag tone={REPAIR_STATUS_TONE[t.status]}>{REPAIR_STATUS_LABEL[t.status]}</Tag>
            {t.warranty ? <Tag tone="bg-info-soft text-info">Garansi</Tag> : null}
            {t.productName} · {t.customerId && full ? <Link href={`/customers/${t.customerId}`} className="text-primary hover:underline">{t.customerName}</Link> : t.customerName}
          </span>
        }
        back={{ href: "/repairs", label: "Semua servis" }}
        actions={<Link href={`/repairs/${t.id}/print`} className="btn"><Printer aria-hidden className="size-4" /> Cetak struk servis</Link>}
      />
      <section className="card mb-4 p-4 md:p-5" aria-label="Alur servis">
        {t.status === "rejected" ? (
          <p className="text-sm"><span className="font-semibold">Servis ditolak.</span> {t.history.at(-1)?.note} Kembalikan barang ke pelanggan.</p>
        ) : (
          <Stepper steps={STEPS} current={at} complete={t.status === "returned"} label="Alur servis" />
        )}
        <HowItWorks className="mt-3" items={["CS mencatat barang, keluhan dan biaya jasa. Gudang menambah suku cadang yang dipakai.", "Stok suku cadang dicek saat ditambahkan, tapi baru dipotong ketika servis ditandai selesai.", "Klaim garansi: suku cadang tidak ditagih, biayanya tetap masuk HPP di laporan laba rugi.", "Bila ada biaya, faktur dibuat otomatis dan muncul di Piutang sampai dibayar."]} />
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4">
          <Card icon={<ClipboardList />} title="Barang & keluhan">
            <dl className="grid gap-3 p-4 text-sm sm:grid-cols-2 md:p-5">
              <div><dt className="eyebrow">Barang</dt><dd>{t.productName}{t.productSku && <span className="code block text-muted">{t.productSku}</span>}</dd></div>
              <div><dt className="eyebrow">No. seri</dt><dd className="code">{t.serial || "-"}</dd></div>
              <div><dt className="eyebrow">Pelanggan</dt><dd>{t.customerName}<span className="block text-muted">{t.customerPhone ? (full ? displayPhone(t.customerPhone) : maskPhone(t.customerPhone)) : "-"}</span></dd></div>
              <div><dt className="eyebrow">Diterima</dt><dd>{dateOnly(`${t.receivedDate}T12:00:00+07:00`)}{origin && <> · dari <Link href={`/orders/${origin.id}`} className="code whitespace-nowrap text-primary hover:underline">{origin.externalOrderId}</Link></>}</dd></div>
              <div className="sm:col-span-2"><dt className="eyebrow">Keluhan</dt><dd>{t.complaint}</dd></div>
            </dl>
            {manage && partsEditable(t) ? (
              <ActionForm action={updateRepairAction} inlineError className="grid gap-3 border-t border-border p-4 sm:grid-cols-[minmax(0,1fr)_10rem] md:p-5">
                <input type="hidden" name="id" value={t.id} />
                <div><label htmlFor="rp-diag" className="label">Hasil diagnosis</label><textarea id="rp-diag" name="diagnosis" rows={2} defaultValue={t.diagnosis} className="input w-full py-2" /></div>
                <div><label htmlFor="rp-fee" className="label">Biaya jasa (Rp)</label><input id="rp-fee" name="serviceFee" inputMode="numeric" defaultValue={t.serviceFee} className="input w-full" /></div>
                <SubmitButton className="btn sm:col-span-2 sm:justify-self-end">Simpan catatan</SubmitButton>
              </ActionForm>
            ) : t.diagnosis ? (
              <p className="border-t border-border p-4 text-sm md:p-5"><span className="eyebrow block">Hasil diagnosis</span>{t.diagnosis}</p>
            ) : null}
          </Card>

          <Card icon={<Package />} title="Suku cadang" description={`Diambil dari ${wh?.name ?? t.warehouseId}. ${partsEditable(t) ? "Stok dipotong saat servis selesai." : "Sudah dipotong dari stok."}`}>
            {t.parts.length === 0 ? (
              <Empty>{parts ? "Belum ada suku cadang. Tambahkan bila dipakai." : "Tidak ada suku cadang."}</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Suku cadang</th><th className="num">Jumlah</th><th className="num">Harga (Rp)</th>{parts && <th className="num">Stok bebas</th>}{parts && <th><span className="sr-only">Aksi</span></th>}</tr></thead>
                  <tbody>
                    {t.parts.map((p) => (
                      <tr key={p.sku}>
                        <td className="min-w-48"><ProductCell name={db.products.find((x) => x.sku === p.sku)?.name ?? p.sku} sku={p.sku} thumb={false} /></td>
                        <td className="num">{number(p.qty)}</td>
                        <td className="num">{t.warranty ? <span className="text-muted">0 (garansi)</span> : number(p.price)}</td>
                        {parts && <td className="num text-muted">{number(free(p.sku))}</td>}
                        {parts && (
                          <td>
                            <ActionForm action={removeRepairPartAction}>
                              <input type="hidden" name="id" value={t.id} />
                              <input type="hidden" name="sku" value={p.sku} />
                              <SubmitButton className="btn-ghost btn-icon" aria-label={`Hapus ${p.sku}`} icon={<Trash2 aria-hidden className="size-4" />}>{null}</SubmitButton>
                            </ActionForm>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {parts && (
              <ActionForm action={addRepairPartAction} inlineError className="flex flex-wrap items-end gap-3 border-t border-border p-4 md:p-5">
                <input type="hidden" name="id" value={t.id} />
                <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                  <label htmlFor="rp-sku" className="label">Tambah suku cadang</label>
                  <select id="rp-sku" name="sku" className="input w-full">
                    {physical.map((p) => <option key={p.sku} value={p.sku}>{p.sku} · {p.name} (stok {free(p.sku)})</option>)}
                  </select>
                </div>
                <div className="w-24"><label htmlFor="rp-qty" className="label">Jumlah</label><input id="rp-qty" name="qty" type="number" min={1} defaultValue={1} className="input w-full" /></div>
                <SubmitButton className="btn">Tambah</SubmitButton>
              </ActionForm>
            )}
          </Card>

          <Card icon={<History />} title="Riwayat">
            <ol className="divide-y divide-border">
              {[...t.history].reverse().map((h, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-2 px-4 py-2.5 text-sm md:px-5">
                  <span><Tag tone={REPAIR_STATUS_TONE[h.status]}>{REPAIR_STATUS_LABEL[h.status]}</Tag> {h.note}</span>
                  <span className="text-xs text-muted">{dateTime(h.at)} · {h.by}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <aside className="min-w-0 space-y-4">
          <Card title="Biaya">
            <dl className="space-y-1 p-4 text-sm md:p-5">
              <div className="flex justify-between"><dt className="text-muted">Suku cadang</dt><dd className="tabular-nums">{rupiah(ch.parts)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Jasa</dt><dd className="tabular-nums">{rupiah(ch.fee)}</dd></div>
              {ch.tax && <div className="flex justify-between"><dt className="text-muted">PPN {ch.tax.rate}%{ch.tax.inclusive ? " (termasuk)" : ""}</dt><dd className="tabular-nums">{rupiah(ch.tax.ppn)}</dd></div>}
              <div className="flex justify-between border-t border-rule pt-2 text-base font-semibold"><dt>Total</dt><dd className="tabular-nums">{rupiah(ch.total)}</dd></div>
            </dl>
            {t.invoiceId && (
              <p className="border-t border-border px-4 py-3 text-sm md:px-5">
                Faktur: {can(role, "invoices.manage") ? <Link href={`/sales/invoices/${t.invoiceId}`} className="code whitespace-nowrap text-primary hover:underline">{salesList(db, "invoices").find((i) => i.id === t.invoiceId)?.number}</Link> : salesList(db, "invoices").find((i) => i.id === t.invoiceId)?.number}
              </p>
            )}
          </Card>
          {manage && NEXT_STATUS[t.status].length > 0 && (
            <Card title="Ubah status">
              <ActionForm action={setRepairStatusAction} inlineError className="space-y-3 p-4 md:p-5">
                <input type="hidden" name="id" value={t.id} />
                <div><label htmlFor="rp-note" className="label">Catatan <span className="font-normal text-muted">(opsional)</span></label><input id="rp-note" name="note" className="input w-full" /></div>
                <div className="flex flex-col gap-2">
                  {NEXT_STATUS[t.status].map((s) => {
                    // One primary button: the step forward in the flow. Going back or rejecting stays quiet.
                    const forward = NEXT_STATUS[t.status].filter((x) => x !== "rejected").sort((a, b) => REPAIR_FLOW.indexOf(b) - REPAIR_FLOW.indexOf(a))[0];
                    const back = REPAIR_FLOW.indexOf(s) < REPAIR_FLOW.indexOf(t.status);
                    return (
                      <SubmitButton key={s} name="status" value={s} className={s === "rejected" ? "btn-ghost" : s === forward ? "btn-primary" : "btn"}>
                        {back ? `Kembali ke ${ACTION_LABEL[s]!.toLowerCase()}` : s === "diagnosis" ? "Mulai diagnosis" : ACTION_LABEL[s]}
                      </SubmitButton>
                    );
                  })}
                </div>
                {NEXT_STATUS[t.status].includes("repaired") && <p className="hint">Selesai: {t.parts.length ? `${t.parts.length} suku cadang dipotong dari stok` : "tanpa suku cadang"}{ch.total > 0 ? `, faktur ${rupiah(ch.total)} dibuat` : ""}.</p>}
              </ActionForm>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
