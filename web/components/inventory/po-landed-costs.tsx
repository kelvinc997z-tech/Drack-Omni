import Link from "next/link";
import type { ReactNode } from "react";
import { Card, Empty } from "@/components/ui";
import { dateOnly, number, rupiah } from "@/lib/format";
import { lcForPo, lcTotal } from "@/lib/inventory/landed-costs";
import type { DB, PurchaseOrder } from "@/lib/types";

/** Landed costs that include this PO, with the PO's share (PO page, Owner/Admin). */
export function PoLandedCosts({ db, po, icon }: { db: DB; po: PurchaseOrder; icon?: ReactNode }) {
  const rows = lcForPo(db, po.id);
  const posted = rows.filter((r) => r.lc.status === "posted").reduce((a, r) => a + r.share, 0);
  return (
    <Card
      icon={icon}
      className="mt-4"
      title="Biaya tambahan (landed cost)"
      description={rows.length ? `Bagian PO ini yang sudah diposting: ${rupiah(posted)}. HPP barangnya sudah termasuk biaya ini.` : "Ongkir pemasok, bea masuk, atau biaya lain untuk barang di PO ini, dibagi ke HPP."}
      actions={<Link href={`/landed-costs/new?po=${po.id}`} className="btn btn-sm">Tambah biaya</Link>}
    >
      {rows.length === 0 ? (
        <Empty title="Belum ada biaya tambahan">Tambahkan bila ada ongkir atau bea yang ditagih terpisah dari harga barang.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>No.</th><th>Tanggal</th><th>Status</th><th className="num">Total biaya (Rp)</th><th className="num">Bagian PO ini (Rp)</th></tr></thead>
            <tbody>
              {rows.map(({ lc, share }) => (
                <tr key={lc.id}>
                  <td><Link href={`/landed-costs/${lc.id}`} className="code text-primary hover:underline">{lc.number}</Link></td>
                  <td className="text-xs whitespace-nowrap">{dateOnly(`${lc.date}T00:00:00+07:00`)}</td>
                  <td>{lc.status === "posted" ? <span className="tag bg-success-soft text-success">Diposting</span> : <span className="tag bg-surface-3 text-neutral-strong">Draft</span>}</td>
                  <td className="num">{number(lcTotal(lc))}</td>
                  <td className="num font-semibold">{number(share)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
