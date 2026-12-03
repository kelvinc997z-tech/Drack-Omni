import { Plus, Wrench } from "lucide-react";
import Link from "next/link";
import { ScrollTabs } from "@/components/scroll-tabs";
import { Tag } from "@/components/sales/bits";
import { Empty, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { dateOnly, number } from "@/lib/format";
import { maskPhone } from "@/lib/sales/customers";
import { salesList } from "@/lib/sales/store";
import type { RepairStatus } from "@/lib/sales/types";
import { REPAIR_STATUS_LABEL, REPAIR_STATUS_TONE } from "@/lib/service/repairs";

export const metadata = { title: "Servis & garansi | Drack Omni" };

const TABS: (RepairStatus | "open" | "all")[] = ["open", "received", "diagnosis", "waiting_parts", "repaired", "returned", "rejected", "all"];
const OPEN: RepairStatus[] = ["received", "diagnosis", "waiting_parts", "repaired"];

export default async function RepairsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { role } = await requireAccess("repairs.view");
  const sp = await searchParams;
  const db = await getDB();
  const all = [...salesList(db, "repairs")].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const status = (TABS as string[]).includes(sp.status ?? "") ? (sp.status as (typeof TABS)[number]) : "open";
  const match = (s: RepairStatus, t: (typeof TABS)[number]) => t === "all" || (t === "open" ? OPEN.includes(s) : s === t);
  const rows = all.filter((t) => match(t.status, status));
  const count = (t: (typeof TABS)[number]) => all.filter((x) => match(x.status, t)).length;
  const manage = can(role, "repairs.manage");
  const full = can(role, "customers.view");
  const label = (t: (typeof TABS)[number]) => (t === "open" ? "Berjalan" : t === "all" ? "Semua" : REPAIR_STATUS_LABEL[t]);

  return (
    <>
      <PageHeader
        title="Servis & garansi"
        subtitle="Barang pelanggan yang diperbaiki atau diklaim garansi. Suku cadang dipotong dari stok saat servis selesai, biaya jasa ditagih lewat faktur."
        actions={manage ? <Link href="/repairs/new" className="btn-primary"><Plus aria-hidden className="size-4" /> Terima barang servis</Link> : undefined}
      />
      <ScrollTabs label="Status servis" activeKey={status} className="-mx-4 mb-4 px-4 py-0.5 md:mx-0 md:px-0">
        <ul className="seg">
          {TABS.map((t) => (
            <li key={t}>
              <Link href={t === "open" ? "/repairs" : `/repairs?status=${t}`} aria-current={status === t ? "page" : undefined} className="seg-item">
                {label(t)}<span className="seg-count">{number(count(t))}</span>
              </Link>
            </li>
          ))}
        </ul>
      </ScrollTabs>
      <div className="card">
        {rows.length === 0 ? (
          <Empty icon={<Wrench aria-hidden />} title={all.length ? `Tidak ada servis "${label(status)}"` : "Belum ada tiket servis"}>
            {all.length ? "Pilih status lain." : manage ? "Catat barang yang diterima dari pelanggan untuk diperbaiki atau klaim garansi." : "Tiket dibuat oleh CS atau Admin."}
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-hover">
              <thead><tr><th>Nomor</th><th>Barang</th><th>Pelanggan</th><th>Diterima</th><th>Jenis</th><th>Status</th></tr></thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id}>
                    <td><Link href={`/repairs/${t.id}`} className="code whitespace-nowrap text-primary hover:underline">{t.number}</Link></td>
                    <td className="min-w-48">{t.productName}{t.serial && <span className="code block text-muted">SN {t.serial}</span>}</td>
                    <td className="min-w-36">{t.customerName}<span className="block text-xs text-muted">{t.customerPhone ? (full ? `0${t.customerPhone.replace(/^62/, "")}` : maskPhone(t.customerPhone)) : ""}</span></td>
                    <td className="text-xs whitespace-nowrap">{dateOnly(`${t.receivedDate}T12:00:00+07:00`)}</td>
                    <td>{t.warranty ? <Tag tone="bg-info-soft text-info">Garansi</Tag> : <Tag tone="bg-surface-3 text-neutral-strong">Berbayar</Tag>}</td>
                    <td><Tag tone={REPAIR_STATUS_TONE[t.status]}>{REPAIR_STATUS_LABEL[t.status]}</Tag></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
