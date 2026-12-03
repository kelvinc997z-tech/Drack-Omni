import { Banknote, CalendarClock, CalendarRange, Download, Factory, HandCoins, ListChecks, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { setPayableBasisAction } from "@/app/finance-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PayStatusBadge } from "@/components/inventory/badges";
import { Card, Empty, PageHeader, Stat, StatRow } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { dateOnly, dayKey, number, rupiah } from "@/lib/format";
import { basisOf, PAY_METHOD_LABEL, payablesSummary, supplierCashOut } from "@/lib/inventory/payables";
import { lcPayables } from "@/lib/inventory/landed-costs";

const day = (key: string) => dateOnly(`${key}T12:00:00+07:00`);

export default async function PayablesPage() {
  const { role } = await requireAccess("finance.view");
  const db = await getDB();
  const now = new Date();
  const s = payablesSummary(db, now);
  // Landed costs billed by a vendor carry their own payable (lib/inventory/landed-costs.ts).
  const lcRows = lcPayables(db, now).filter((r) => r.outstanding > 0);
  const basis = basisOf(db);
  const month = dayKey(now).slice(0, 7);
  const cash = supplierCashOut(db, `${month}-01`, dayKey(now));
  const payments = (db.purchaseOrders ?? [])
    .flatMap((po) => (po.payments ?? []).map((p) => ({ p, po })))
    .sort((a, b) => b.p.date.localeCompare(a.p.date) || b.p.createdAt.localeCompare(a.p.createdAt))
    .slice(0, 10);
  const supplierName = (id: string) => db.suppliers?.find((x) => x.id === id)?.name ?? "Pemasok dihapus";

  return (
    <>
      <PageHeader
        title="Hutang pemasok"
        subtitle={`Sisa bayar per PO ke pemasok, dihitung dari ${basis === "received" ? "nilai barang yang sudah diterima" : "nilai PO yang dipesan"}. Jatuh tempo = tanggal ${basis === "received" ? "barang diterima" : "PO"} + termin pemasok.`}
        actions={
          <a className="btn" href="/finance/payables/export" download>
            <Download aria-hidden className="size-4" />
            Export CSV
          </a>
        }
      />
      <StatRow>
        <Stat icon={<HandCoins />} label="Total hutang" value={rupiah(s.outstanding)} hint={`${number(s.owing.length)} PO belum lunas`} />
        <Stat icon={<CalendarClock />} label="Lewat jatuh tempo" value={rupiah(s.overdue)} tone={s.overdue ? "danger" : "good"} hint={s.overdueCount ? `${number(s.overdueCount)} PO, bayar segera` : "Tidak ada"} />
        <Stat icon={<CalendarRange />} label="Jatuh tempo 7 hari" value={rupiah(s.dueSoon)} tone={s.dueSoon ? "warn" : "default"} hint="Belum lewat, jatuh tempo minggu ini" />
        <Stat icon={<Banknote />} label="Dibayar bulan ini" value={rupiah(cash.net)} hint={cash.refunded ? `Setelah refund ${rupiah(cash.refunded)}` : `${number(cash.count)} pembayaran, arus kas keluar`} />
      </StatRow>

      <Card icon={<ListChecks />} title="PO belum lunas" description="Urut jatuh tempo terdekat. Catat pembayaran di halaman PO." className="mt-4">
        {s.owing.length === 0 ? (
          <Empty title="Tidak ada hutang">Semua PO yang barangnya sudah diterima telah dibayar.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-hover">
              <thead>
                <tr><th>No. PO</th><th>Pemasok</th><th>Jatuh tempo</th><th>Status</th><th className="num">Hutang (Rp)</th><th className="num">Dibayar (Rp)</th><th className="num">Sisa (Rp)</th></tr>
              </thead>
              <tbody>
                {s.owing.map((r) => (
                  <tr key={r.po.id}>
                    <td className="whitespace-nowrap"><Link href={`/purchasing/${r.po.id}`} className="code font-medium text-primary hover:underline">{r.po.number}</Link></td>
                    <td className="min-w-40">{r.supplier ? <Link href={`/purchasing/suppliers/${r.supplier.id}`} className="hover:text-primary hover:underline">{r.supplier.name}</Link> : "Pemasok dihapus"}</td>
                    <td className={`text-xs whitespace-nowrap ${r.overdue ? "font-semibold text-danger" : "text-muted"}`}>
                      {r.dueDate ? day(r.dueDate) : "-"}
                      <div>{r.overdue ? `lewat ${number(r.daysLate!)} hari` : r.daysLate !== null ? (r.daysLate === 0 ? "hari ini" : `${number(-r.daysLate)} hari lagi`) : ""}</div>
                    </td>
                    <td><PayStatusBadge status={r.status} overdue={r.overdue} /></td>
                    <td className="num">{number(r.payable)}</td>
                    <td className="num">{number(r.paid)}</td>
                    <td className={`num font-semibold ${r.overdue ? "text-danger" : ""}`}>{number(r.outstanding)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><th colSpan={6} className="text-left">Total</th><td className="num font-semibold">{number(s.outstanding)}</td></tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      <div className="mt-4 grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <Card icon={<Factory />} title="Saldo per pemasok" description="DP = dibayar di muka untuk barang yang belum tiba">
          {s.bySupplier.length === 0 ? (
            <Empty title="Semua saldo nol">Tidak ada hutang, DP, atau refund yang tertunda.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Pemasok</th><th>Tempo terdekat</th><th className="num">Hutang (Rp)</th><th className="num">Lewat tempo (Rp)</th><th className="num">DP / refund (Rp)</th></tr></thead>
                <tbody>
                  {s.bySupplier.map((b) => (
                    <tr key={b.supplierId}>
                      <td className="min-w-40"><Link href={`/purchasing/suppliers/${b.supplierId}`} className="font-medium text-primary hover:underline">{b.name}</Link></td>
                      <td className="text-xs whitespace-nowrap text-muted">{b.nextDue ? day(b.nextDue) : "-"}</td>
                      <td className="num">{number(b.outstanding)}</td>
                      <td className={`num ${b.overdue ? "font-semibold text-danger" : ""}`}>{number(b.overdue)}</td>
                      <td className="num text-xs">{b.prepaid ? `DP ${number(b.prepaid)}` : ""}{b.prepaid && b.refundDue ? " · " : ""}{b.refundDue ? <span className="font-semibold text-danger">refund {number(b.refundDue)}</span> : ""}{!b.prepaid && !b.refundDue ? "-" : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card icon={<Banknote />} title="Pembayaran terakhir" description="Arus kas keluar ke pemasok. Tidak masuk laba rugi, karena laba rugi sudah memakai HPP barang terjual.">
          {payments.length === 0 ? (
            <Empty title="Belum ada pembayaran">Pembayaran dicatat di halaman masing-masing PO.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Tanggal</th><th>PO</th><th>Metode</th><th className="num">Nominal (Rp)</th></tr></thead>
                <tbody>
                  {payments.map(({ p, po }) => (
                    <tr key={p.id}>
                      <td className="text-xs whitespace-nowrap">{day(p.date)}</td>
                      <td className="whitespace-nowrap"><Link href={`/purchasing/${po.id}`} className="code text-primary hover:underline">{po.number}</Link><div className="text-xs text-muted">{supplierName(po.supplierId)}</div></td>
                      <td className="text-xs">{p.kind === "refund" ? "Refund masuk" : PAY_METHOD_LABEL[p.method]}{p.reference ? <span className="code block text-muted">{p.reference}</span> : null}</td>
                      <td className={`num ${p.kind === "refund" ? "text-success" : ""}`}>{p.kind === "refund" ? "+" : "−"}{number(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {lcRows.length > 0 && (
        <Card icon={<Banknote />} title="Hutang biaya tambahan pembelian" description="Ongkir, bea, atau biaya lain yang ditagih vendor terpisah dari PO. Bayar di halaman biayanya." className="mt-4">
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>No.</th><th>Vendor</th><th>Jatuh tempo</th><th>Status</th><th className="num">Sisa (Rp)</th></tr></thead>
              <tbody>
                {lcRows.map((r) => (
                  <tr key={r.lc.id}>
                    <td><Link href={`/landed-costs/${r.lc.id}`} className="code text-primary hover:underline">{r.lc.number}</Link></td>
                    <td className="text-xs">{db.suppliers?.find((x) => x.id === r.lc.vendorId)?.name ?? "Vendor dihapus"}</td>
                    <td className="text-xs whitespace-nowrap">{r.dueDate ? dateOnly(`${r.dueDate}T12:00:00+07:00`) : "-"}</td>
                    <td><PayStatusBadge status={r.status} overdue={r.overdue} /></td>
                    <td className="num font-semibold">{number(r.outstanding)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {can(role, "finance.manage") && (
        <Card icon={<SlidersHorizontal />} title="Dasar perhitungan hutang" className="mt-4">
          <ActionForm action={setPayableBasisAction} className="flex flex-wrap items-end gap-4 p-4 md:p-5">
            <fieldset className="min-w-0 flex-1">
              <legend className="label">Hutang PO dihitung dari</legend>
              <div className="mt-1 flex flex-wrap gap-x-6 gap-y-1">
                <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8">
                  <input type="radio" name="basis" value="received" defaultChecked={basis === "received"} className="size-4 accent-primary" />
                  Nilai barang diterima (disarankan)
                </label>
                <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8">
                  <input type="radio" name="basis" value="ordered" defaultChecked={basis === "ordered"} className="size-4 accent-primary" />
                  Nilai PO saat dipesan
                </label>
              </div>
              <p className="hint">Nilai diterima mengikuti faktur per kiriman: barang yang belum datang belum jadi hutang, pembayaran di muka tercatat sebagai DP.</p>
            </fieldset>
            <SubmitButton className="btn">Simpan</SubmitButton>
          </ActionForm>
        </Card>
      )}
    </>
  );
}
