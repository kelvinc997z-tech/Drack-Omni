import { FileText, Plus } from "lucide-react";
import Link from "next/link";
import { createPurchaseOrderAction } from "@/app/inventory-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PoStatusBadge } from "@/components/inventory/badges";
import { PoApprovalTag } from "@/components/inventory/po-approval";
import { approvalSettings, pendingApprovals } from "@/lib/approvals";
import { Card, Empty, PageHeader, Stat, StatRow } from "@/components/ui";
import { getDB } from "@/lib/data";
import { dateOnly, number, rupiah } from "@/lib/format";
import { isLate, poTotal, remainingOf } from "@/lib/inventory/purchasing";
import { list } from "@/lib/inventory/store";
import type { PurchaseOrder } from "@/lib/types";
import { ScrollTabs } from "@/components/scroll-tabs";

const TABS: { key: PurchaseOrder["status"] | "open" | "all"; label: string }[] = [
  { key: "open", label: "Berjalan" },
  { key: "draft", label: "Draft" },
  { key: "received", label: "Selesai" },
  { key: "cancelled", label: "Dibatalkan" },
  { key: "all", label: "Semua" },
];

const isOpen = (p: PurchaseOrder) => p.status === "ordered" || p.status === "partial";

export default async function PurchaseOrdersPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "open" } = await searchParams;
  const db = await getDB();
  const pos = list(db, "purchaseOrders");
  const suppliers = list(db, "suppliers");
  const match = (p: PurchaseOrder, key: string) => (key === "all" ? true : key === "open" ? isOpen(p) : p.status === key);
  const shown = pos.filter((p) => match(p, status)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const open = pos.filter(isOpen);
  const incomingUnits = open.reduce((a, p) => a + p.lines.reduce((s, l) => s + remainingOf(l), 0), 0);
  const incomingValue = open.reduce((a, p) => a + p.lines.reduce((s, l) => s + remainingOf(l) * l.unitCost, 0), 0);
  const late = open.filter((p) => isLate(p)).length;
  const approvalsOn = approvalSettings(db).enabled;
  const waiting = pendingApprovals(db).length;

  return (
    <>
      <PageHeader
        title="Purchase order"
        subtitle="Pesan barang ke pemasok, lalu terima ke gudang. Stok dan HPP ikut diperbarui saat barang diterima."
        actions={
          <Link href="/purchasing/approvals" className="btn">
            {approvalsOn ? `Persetujuan PO${waiting ? ` (${number(waiting)} menunggu)` : ""}` : "Aturan persetujuan PO"}
          </Link>
        }
      />
      <StatRow>
        <Stat label="PO berjalan" value={number(open.length)} />
        <Stat label="Unit dalam perjalanan" value={number(incomingUnits)} />
        <Stat label="Nilai belum diterima" value={rupiah(incomingValue)} />
        <Stat label="Lewat perkiraan tiba" value={number(late)} tone={late ? "warn" : "good"} hint={late ? "Hubungi pemasok" : "Semua sesuai jadwal"} />
      </StatRow>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-3">
        <Card
          title="Daftar PO"
          className="xl:col-span-2"
          actions={
            <ScrollTabs label="Status PO" activeKey={status} className="-mx-1 max-w-[calc(100%+0.5rem)] px-1 py-0.5">
            <ul className="seg">
              {TABS.map((t) => (
                <li key={t.key}>
                  <Link href={t.key === "open" ? "/purchasing" : `/purchasing?status=${t.key}`} aria-current={status === t.key ? "page" : undefined} className="seg-item">
                    {t.label}
                    <span className="seg-count">{number(pos.filter((p) => match(p, t.key)).length)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            </ScrollTabs>
          }
        >
          {shown.length === 0 ? (
            <Empty icon={<FileText aria-hidden />} title="Tidak ada PO di tab ini">
              {pos.length ? "Pilih tab lain, atau buat PO baru dari formulir di samping." : "Buat PO pertama dari formulir di samping, atau dari halaman Saran restock."}
            </Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-hover">
                <thead>
                  <tr><th>No. PO</th><th>Pemasok</th><th>Status</th><th>Perkiraan tiba</th><th className="num">Diterima</th><th className="num">Total (Rp)</th></tr>
                </thead>
                <tbody>
                  {shown.map((p) => {
                    const qty = p.lines.reduce((a, l) => a + l.qty, 0);
                    const got = p.lines.reduce((a, l) => a + l.receivedQty, 0);
                    const lateRow = isLate(p);
                    return (
                      <tr key={p.id}>
                        <td className="whitespace-nowrap">
                          <Link href={`/purchasing/${p.id}`} className="code font-medium text-primary hover:underline">{p.number}</Link>
                          <div className="text-xs text-muted">{dateOnly(p.createdAt)}</div>
                        </td>
                        <td className="min-w-40">{suppliers.find((s) => s.id === p.supplierId)?.name ?? "Pemasok dihapus"}</td>
                        <td><span className="flex flex-wrap gap-1"><PoStatusBadge status={p.status} /><PoApprovalTag db={db} po={p} /></span></td>
                        <td className={`text-xs whitespace-nowrap ${lateRow ? "font-semibold text-warning" : "text-muted"}`}>{p.expectedAt ? dateOnly(p.expectedAt) : "Belum dipesan"}{lateRow ? " (terlambat)" : ""}</td>
                        <td className="num">{number(got)} <span className="text-muted">/ {number(qty)}</span></td>
                        <td className="num">{number(poTotal(p))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Buat PO baru" description="Mulai dari draft, isi barangnya di halaman berikut.">
          {suppliers.length === 0 ? (
            <Empty title="Belum ada pemasok" action={<Link href="/purchasing/suppliers" className="btn">Tambah pemasok</Link>}>PO butuh pemasok. Tambahkan pemasok dulu.</Empty>
          ) : (
            <ActionForm action={createPurchaseOrderAction} inlineError className="space-y-3 p-4 md:p-5">
              <div>
                <label htmlFor="po-sup" className="label">Pemasok</label>
                <select id="po-sup" name="supplierId" className="input w-full">{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name} (lead time {s.leadTimeDays} hari)</option>)}</select>
              </div>
              <div>
                <label htmlFor="po-wh" className="label">Gudang tujuan</label>
                <select id="po-wh" name="warehouseId" defaultValue={db.settings.defaultWarehouseId} className="input w-full">{db.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
              </div>
              <div>
                <label htmlFor="po-note" className="label">Catatan <span className="font-normal text-muted">(opsional)</span></label>
                <input id="po-note" name="note" className="input w-full" placeholder="Termin, alamat kirim, dll." />
              </div>
              <SubmitButton className="btn-primary w-full" icon={<Plus aria-hidden className="size-4" />}>Buat draft PO</SubmitButton>
            </ActionForm>
          )}
        </Card>
      </div>
    </>
  );
}
