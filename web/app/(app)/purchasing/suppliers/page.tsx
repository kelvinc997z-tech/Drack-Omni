import { ChevronRight, Truck } from "lucide-react";
import Link from "next/link";
import { SupplierForm } from "@/components/inventory/supplier-form";
import { Card, Empty, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { dayKey, number, rupiah } from "@/lib/format";
import { supplierPayable } from "@/lib/inventory/payables";
import { list } from "@/lib/inventory/store";
import { supplierStats } from "@/lib/inventory/supplier-prices";
import { termsLabel } from "@/lib/inventory/supplier-profile";

const pct = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 0 });

export default async function SuppliersPage() {
  const { role } = await requireAccess("inventory.adjust");
  const db = await getDB();
  const finance = can(role, "finance.view");
  const suppliers = list(db, "suppliers");
  const products = db.products.filter((p) => !p.bundle?.length);
  const now = new Date();
  const rows = suppliers.map((s) => ({ s, st: supplierStats(db, s.id, now), pay: finance ? supplierPayable(db, s.id, now) : null }));

  return (
    <>
      <PageHeader title="Pemasok" subtitle="Kontak, termin bayar, belanja dan ketepatan kirim tiap pemasok. Buka pemasok untuk daftar harga dan riwayat PO." />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
        <Card title={`${number(suppliers.length)} pemasok`} className="min-w-0 xl:col-span-2">
          {suppliers.length === 0 ? (
            <Empty icon={<Truck aria-hidden />} title="Belum ada pemasok">Tambahkan pemasok lewat formulir di samping.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-hover">
                <thead>
                  <tr>
                    <th>Pemasok</th>
                    <th>Termin</th>
                    <th className="num">PO</th>
                    <th className="num">Belanja {dayKey(now).slice(0, 4)} (Rp)</th>
                    <th className="num">Tepat waktu</th>
                    {finance && <th className="num">Hutang (Rp)</th>}
                    <th><span className="sr-only">Buka</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ s, st, pay }) => (
                    <tr key={s.id}>
                      <td className="min-w-48">
                        <Link href={`/purchasing/suppliers/${s.id}`} className="font-medium text-primary hover:underline">{s.name}</Link>
                        <div className="text-xs text-muted">{[s.city, s.contact, s.phone].filter(Boolean).join(" · ") || "Kontak belum diisi"}</div>
                      </td>
                      <td className="text-xs whitespace-nowrap">{termsLabel(s.paymentTermsDays)}<div className="text-muted">Lead time {s.leadTimeDays} hr</div></td>
                      <td className="num">{number(st.poCount)}{st.openCount ? <div className="text-xs text-muted">{number(st.openCount)} berjalan</div> : null}</td>
                      <td className="num">{number(st.spendYear)}</td>
                      <td className={`num ${st.onTimeRate !== null && st.onTimeRate < 0.8 ? "font-semibold text-warning" : ""}`}>{st.onTimeRate === null ? "-" : pct.format(st.onTimeRate)}</td>
                      {finance && (
                        <td className={`num ${pay!.overdue ? "font-semibold text-danger" : ""}`}>
                          {number(pay!.outstanding)}
                          {pay!.overdue ? <div className="text-xs">{rupiah(pay!.overdue)} lewat tempo</div> : null}
                        </td>
                      )}
                      <td className="w-10">
                        <Link href={`/purchasing/suppliers/${s.id}`} aria-label={`Buka ${s.name}`} className="btn-icon btn-ghost"><ChevronRight aria-hidden className="size-4" /></Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title="Tambah pemasok">
          <SupplierForm products={products} showBank={can(role, "finance.manage")} />
        </Card>
      </div>
    </>
  );
}
