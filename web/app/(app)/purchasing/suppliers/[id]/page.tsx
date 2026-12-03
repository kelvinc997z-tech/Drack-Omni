import { Building2, FileText, History, Plus, Save, Tags } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addSupplierPriceAction, saveSupplierPricesAction } from "@/app/inventory-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PayStatusBadge, PoStatusBadge } from "@/components/inventory/badges";
import { SupplierForm } from "@/components/inventory/supplier-form";
import { Card, Empty, PageHeader, ProductCell, Stat, StatRow } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { dateOnly, dayKey, number, rupiah } from "@/lib/format";
import { poPayable, supplierPayable } from "@/lib/inventory/payables";
import { list } from "@/lib/inventory/store";
import { lastPricesOf, priceComparison, supplierStats } from "@/lib/inventory/supplier-prices";
import { formatNpwp, termsLabel } from "@/lib/inventory/supplier-profile";

const pct = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 0 });
const days = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

export default async function SupplierDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { role } = await requireAccess("inventory.adjust");
  const db = await getDB();
  const s = list(db, "suppliers").find((x) => x.id === id);
  if (!s) notFound();
  const finance = can(role, "finance.view");
  const now = new Date();
  const st = supplierStats(db, s.id, now);
  const pay = finance ? supplierPayable(db, s.id, now) : null;
  const physical = db.products.filter((p) => !p.bundle?.length);
  const product = (sku: string) => db.products.find((p) => p.sku === sku);
  const prices = [...(s.prices ?? [])].sort((a, b) => a.sku.localeCompare(b.sku));
  const unpriced = physical.filter((p) => !prices.some((x) => x.sku === p.sku));
  const last = lastPricesOf(db, s.id);
  const pos = list(db, "purchaseOrders").filter((p) => p.supplierId === s.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const year = dayKey(now).slice(0, 4);

  return (
    <>
      <PageHeader
        title={s.name}
        subtitle={[s.city, s.contact, termsLabel(s.paymentTermsDays), `lead time ${s.leadTimeDays} hari`].filter(Boolean).join(" · ")}
        back={{ href: "/purchasing/suppliers", label: "Semua pemasok" }}
      />
      <StatRow>
        <Stat label={`Belanja ${year}`} value={rupiah(st.spendYear)} hint={`Semua waktu ${rupiah(st.spendAll)}`} />
        <Stat label="Jumlah PO" value={number(st.poCount)} hint={st.openCount ? `${number(st.openCount)} masih berjalan` : "Tanpa draft"} />
        <Stat
          label="Tepat waktu"
          value={st.onTimeRate === null ? "-" : pct.format(st.onTimeRate)}
          tone={st.onTimeRate === null ? "default" : st.onTimeRate >= 0.8 ? "good" : "warn"}
          hint={st.onTimeBase ? `Dari ${number(st.onTimeBase)} PO selesai · rata-rata tiba ${st.avgLeadDays === null ? "-" : `${days.format(st.avgLeadDays)} hari`}` : "Belum ada PO selesai"}
        />
        {pay ? (
          <Stat label="Hutang" value={rupiah(pay.outstanding)} tone={pay.overdue ? "danger" : "default"} hint={pay.overdue ? `${rupiah(pay.overdue)} lewat jatuh tempo` : pay.refundDue ? `Pemasok perlu mengembalikan ${rupiah(pay.refundDue)}` : "Tidak ada yang lewat jatuh tempo"} href="/finance/payables" />
        ) : (
          <Stat label="Rata-rata lead time aktual" value={st.avgLeadDays === null ? "-" : `${days.format(st.avgLeadDays)} hari`} hint={`Disetel ${s.leadTimeDays} hari`} />
        )}
      </StatRow>

      <div className="mt-4 grid grid-cols-1 items-start gap-4 xl:grid-cols-5">
        <div className="grid min-w-0 gap-4 xl:col-span-3">
          <Card icon={<Tags />} title="Daftar harga" description="Harga ini mengisi harga beli otomatis saat membuat PO. Kosongkan harga untuk menghapus baris.">
            {prices.length === 0 ? (
              <Empty title="Belum ada harga">Tambahkan harga per SKU di bawah, atau centang &quot;Simpan ke daftar harga&quot; saat mengisi PO.</Empty>
            ) : (
              <ActionForm action={saveSupplierPricesAction} inlineError>
                <input type="hidden" name="id" value={s.id} />
                <div className="overflow-x-auto">
                  <table className="table">
                    <thead><tr><th>Produk</th><th className="num">Harga / unit (Rp)</th><th className="num">Min. order</th><th>Pembanding</th><th>Diperbarui</th></tr></thead>
                    <tbody>
                      {prices.map((p) => {
                        const offers = priceComparison(db, p.sku);
                        const best = offers[0];
                        const cheapest = offers.find((o) => o.supplierId === s.id)?.cheapest;
                        return (
                          <tr key={p.sku}>
                            <td className="min-w-52"><ProductCell name={product(p.sku)?.name ?? p.sku} sku={p.sku} href={`/products/${encodeURIComponent(p.sku)}`} thumb={false} /></td>
                            <td className="num"><label className="sr-only" htmlFor={`pr-${p.sku}`}>Harga {p.sku}</label><input id={`pr-${p.sku}`} name={`price:${p.sku}`} type="number" inputMode="numeric" min={0} defaultValue={p.unitCost} className="input w-32 text-right tabular-nums" /></td>
                            <td className="num"><label className="sr-only" htmlFor={`mq-${p.sku}`}>Minimal order {p.sku}</label><input id={`mq-${p.sku}`} name={`moq:${p.sku}`} type="number" inputMode="numeric" min={1} defaultValue={p.minQty ?? ""} className="input w-24 text-right tabular-nums" /></td>
                            <td className="text-xs">{cheapest ? <span className="tag bg-success-soft text-success">Termurah</span> : best ? <span className="text-muted">{best.name}: {rupiah(best.unitCost)}</span> : "-"}</td>
                            <td className="text-xs whitespace-nowrap text-muted">{dateOnly(p.updatedAt)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="flex justify-end border-t border-border p-4 md:p-5">
                  <SubmitButton className="btn" icon={<Save aria-hidden className="size-4" />}>Simpan daftar harga</SubmitButton>
                </div>
              </ActionForm>
            )}
            {unpriced.length > 0 && (
              <ActionForm action={addSupplierPriceAction} inlineError className="grid gap-3 border-t border-border p-4 sm:grid-cols-[minmax(0,1fr)_8rem_7rem_auto] sm:items-end md:p-5">
                <input type="hidden" name="id" value={s.id} />
                <div className="min-w-0">
                  <label htmlFor="np-sku" className="label">Tambah produk</label>
                  <select id="np-sku" name="sku" className="input w-full">
                    {unpriced.map((p) => <option key={p.sku} value={p.sku}>{p.sku}: {p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="np-cost" className="label">Harga (Rp)</label>
                  <input id="np-cost" name="unitCost" type="number" inputMode="numeric" min={0} required className="input w-full" />
                </div>
                <div>
                  <label htmlFor="np-moq" className="label">Min. order</label>
                  <input id="np-moq" name="minQty" type="number" inputMode="numeric" min={1} className="input w-full" />
                </div>
                <SubmitButton className="btn" icon={<Plus aria-hidden className="size-4" />}>Tambah</SubmitButton>
              </ActionForm>
            )}
          </Card>

          <Card icon={<FileText />} title="Riwayat PO" description={`${number(pos.length)} PO, terbaru di atas`}>
            {pos.length === 0 ? (
              <Empty title="Belum ada PO" action={<Link href="/purchasing" className="btn">Buat PO</Link>}>PO ke pemasok ini akan tampil di sini.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="table table-hover">
                  <thead><tr><th>No. PO</th><th>Status</th><th>Tiba</th>{finance && <th>Pembayaran</th>}<th className="num">Total (Rp)</th></tr></thead>
                  <tbody>
                    {pos.map((p) => {
                      const r = finance ? poPayable(db, p, now) : null;
                      const lastRcv = p.receipts.at(-1)?.at;
                      const late = lastRcv && p.expectedAt && dayKey(lastRcv) > dayKey(p.expectedAt);
                      return (
                        <tr key={p.id}>
                          <td className="whitespace-nowrap"><Link href={`/purchasing/${p.id}`} className="code font-medium text-primary hover:underline">{p.number}</Link><div className="text-xs text-muted">{dateOnly(p.createdAt)}</div></td>
                          <td><PoStatusBadge status={p.status} /></td>
                          <td className={`text-xs whitespace-nowrap ${late ? "font-semibold text-warning" : "text-muted"}`}>{lastRcv ? `${dateOnly(lastRcv)}${late ? " (terlambat)" : ""}` : p.expectedAt ? `Perkiraan ${dateOnly(p.expectedAt)}` : "-"}</td>
                          {finance && <td>{r && p.status !== "draft" ? <PayStatusBadge status={r.status} overdue={r.overdue} /> : <span className="text-xs text-muted">-</span>}</td>}
                          <td className="num">{number(p.lines.reduce((a, l) => a + Math.round(l.qty * l.unitCost), 0))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card icon={<History />} title="Harga terakhir per SKU" description="Harga beli dari penerimaan barang terakhir">
            {last.length === 0 ? (
              <Empty title="Belum ada penerimaan">Harga terakhir tercatat saat barang dari pemasok ini diterima.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Produk</th><th className="num">Harga terakhir (Rp)</th><th className="num">Daftar harga (Rp)</th><th>Diterima</th></tr></thead>
                  <tbody>
                    {last.map((l) => {
                      const listed = prices.find((p) => p.sku === l.sku);
                      return (
                        <tr key={l.sku}>
                          <td className="min-w-52"><ProductCell name={product(l.sku)?.name ?? l.sku} sku={l.sku} thumb={false} /></td>
                          <td className="num">{number(l.unitCost)}</td>
                          <td className="num">{listed ? number(listed.unitCost) : <span className="text-muted">-</span>}</td>
                          <td className="text-xs whitespace-nowrap text-muted">{dateOnly(l.at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        <div className="grid min-w-0 gap-4 xl:col-span-2">
          <Card icon={<Building2 />} title="Profil pemasok">
            {finance && (s.bankName || s.npwp) && (
              <dl className="grid gap-x-4 gap-y-1 border-b border-border px-4 py-4 text-sm sm:grid-cols-[auto_1fr] md:px-5">
                {s.bankName && (<><dt className="text-muted">Rekening</dt><dd><span className="font-medium">{s.bankName}</span> <span className="code">{s.bankAccount}</span>{s.bankHolder ? ` a.n. ${s.bankHolder}` : ""}</dd></>)}
                {s.npwp && (<><dt className="text-muted">NPWP</dt><dd className="code">{formatNpwp(s.npwp)}</dd></>)}
              </dl>
            )}
            <SupplierForm supplier={s} products={physical} showBank={can(role, "finance.manage")} />
          </Card>
        </div>
      </div>
    </>
  );
}
