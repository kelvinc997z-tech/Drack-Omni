import Link from "next/link";
import { Card, Empty, PageHeader, Stat, StatRow } from "@/components/ui";
import { PayStatusBadge } from "@/components/inventory/badges";
import { getDB } from "@/lib/data";
import { dateOnly, number, rupiah } from "@/lib/format";
import { lcPayable, lcTotal, listLandedCosts, LC_METHOD_LABEL } from "@/lib/inventory/landed-costs";

export default async function LandedCostsPage() {
  const db = await getDB();
  const all = [...listLandedCosts(db)].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const posted = all.filter((l) => l.status === "posted");
  const drafts = all.filter((l) => l.status === "draft");
  const owing = posted.map((l) => lcPayable(l)).filter((p) => p.outstanding > 0);
  const poNumber = (id: string) => db.purchaseOrders?.find((p) => p.id === id)?.number ?? "PO dihapus";
  const supplierName = (id: string | null) => (id ? db.suppliers?.find((s) => s.id === id)?.name ?? "Vendor dihapus" : "Dibayar langsung");

  return (
    <>
      <PageHeader
        title="Biaya tambahan pembelian"
        subtitle="Ongkir pemasok, bea masuk, dan biaya lain dibagi ke HPP barang yang sudah diterima. HPP baru berlaku sejak biaya diposting; barang yang sudah terjual tidak dihitung ulang."
        actions={<Link href="/landed-costs/new" className="btn-primary">Catat biaya tambahan</Link>}
      />
      <StatRow>
        <Stat label="Diposting" value={number(posted.length)} hint={`${rupiah(posted.reduce((a, l) => a + lcTotal(l), 0))} masuk HPP`} />
        <Stat label="Draft" value={number(drafts.length)} tone={drafts.length ? "warn" : "default"} hint={drafts.length ? "Belum mengubah HPP" : "Tidak ada"} />
        <Stat label="Hutang vendor" value={rupiah(owing.reduce((a, p) => a + p.outstanding, 0))} tone={owing.some((p) => p.overdue) ? "danger" : "default"} hint={owing.length ? `${number(owing.length)} biaya belum lunas` : "Lunas semua"} />
      </StatRow>
      <Card className="mt-4" title="Semua biaya tambahan">
        {all.length === 0 ? (
          <Empty title="Belum ada biaya tambahan" action={<Link href="/landed-costs/new" className="btn">Catat biaya tambahan</Link>}>
            Catat ongkir atau bea yang ditagih terpisah dari harga barang, supaya HPP mencerminkan biaya sebenarnya.
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-hover">
              <thead><tr><th>No.</th><th>Tanggal</th><th>PO</th><th>Dibagi menurut</th><th>Vendor</th><th>Status</th><th className="num">Total (Rp)</th></tr></thead>
              <tbody>
                {all.map((l) => {
                  const pay = lcPayable(l);
                  return (
                    <tr key={l.id}>
                      <td><Link href={`/landed-costs/${l.id}`} className="code text-primary hover:underline">{l.number}</Link></td>
                      <td className="text-xs whitespace-nowrap">{dateOnly(`${l.date}T00:00:00+07:00`)}</td>
                      <td className="code text-xs">{l.poIds.map(poNumber).join(", ")}</td>
                      <td className="text-xs">{LC_METHOD_LABEL[l.method]}</td>
                      <td className="text-xs">{supplierName(l.vendorId)}</td>
                      <td className="whitespace-nowrap">
                        {l.status === "draft" ? <span className="tag bg-surface-3 text-neutral-strong">Draft</span> : <span className="tag bg-success-soft text-success">Diposting</span>}
                        {pay.total > 0 && <span className="ml-1"><PayStatusBadge status={pay.status} overdue={pay.overdue} /></span>}
                      </td>
                      <td className="num font-semibold">{number(lcTotal(l))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
