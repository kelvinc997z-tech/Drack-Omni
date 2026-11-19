import { ClipboardCheck, Plus } from "lucide-react";
import Link from "next/link";
import { createStocktakeAction } from "@/app/inventory-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { StocktakeBadge } from "@/components/inventory/badges";
import { Card, Empty, PageHeader } from "@/components/ui";
import { getDB } from "@/lib/data";
import { dateTime, number } from "@/lib/format";
import { list } from "@/lib/inventory/store";

export default async function StocktakeListPage() {
  const db = await getDB();
  const sessions = [...list(db, "stocktakes")].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const physical = db.products.filter((p) => !p.bundle?.length);
  const whName = (w: string) => db.warehouses.find((x) => x.id === w)?.name ?? w;

  return (
    <>
      <PageHeader
        title="Stock opname"
        subtitle="Hitung stok fisik per gudang, cek selisihnya, lalu posting semua penyesuaian sekaligus."
        actions={<Link href="/inventory" className="btn">Kembali ke stok</Link>}
      />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
        <Card title="Sesi opname" className="xl:col-span-2">
          {sessions.length === 0 ? (
            <Empty icon={<ClipboardCheck aria-hidden />} title="Belum ada sesi">Buat sesi pertama lewat formulir di samping.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-hover">
                <thead><tr><th>No.</th><th>Gudang</th><th>Status</th><th className="num">Dihitung</th><th className="num">Selisih</th><th>Dibuat</th></tr></thead>
                <tbody>
                  {sessions.map((s) => {
                    const counted = s.lines.filter((l) => l.counted !== null);
                    const diff = counted.filter((l) => l.counted !== l.snapshot).length;
                    return (
                      <tr key={s.id}>
                        <td className="whitespace-nowrap">
                          <Link href={`/stocktake/${s.id}`} className="code font-medium text-primary hover:underline">{s.number}</Link>
                          {s.note && <div className="text-xs text-muted">{s.note}</div>}
                        </td>
                        <td className="whitespace-nowrap">{whName(s.warehouseId)}</td>
                        <td><StocktakeBadge status={s.status} /></td>
                        <td className="num">{number(counted.length)} <span className="text-muted">/ {number(s.lines.length)}</span></td>
                        <td className="num">{number(diff)} SKU</td>
                        <td className="text-xs whitespace-nowrap text-muted">{dateTime(s.createdAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Sesi baru">
          <ActionForm action={createStocktakeAction} inlineError className="space-y-4 p-4 md:p-5">
            <div>
              <label htmlFor="so-wh" className="label">Gudang</label>
              <select id="so-wh" name="warehouseId" defaultValue={db.settings.defaultWarehouseId} className="input w-full">{db.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
            </div>
            <fieldset>
              <legend className="label">Cakupan</legend>
              <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8"><input type="radio" name="scope" value="all" defaultChecked className="size-4 accent-primary" /> Semua SKU ({number(physical.length)})</label>
              <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8"><input type="radio" name="scope" value="selected" className="size-4 accent-primary" /> Hanya SKU yang dicentang</label>
              <div className="mt-2 max-h-56 overflow-y-auto rounded-md border border-border p-2">
                {physical.map((p) => (
                  <label key={p.sku} className="flex min-h-11 items-center gap-2 rounded-sm px-1 text-sm hover:bg-surface-2 md:min-h-8">
                    <input type="checkbox" name="skus" value={p.sku} className="size-4 accent-primary" />
                    <span className="min-w-0 truncate"><span className="code">{p.sku}</span> <span className="text-muted">{p.name}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor="so-note" className="label">Catatan <span className="font-normal text-muted">(opsional)</span></label>
              <input id="so-note" name="note" className="input w-full" placeholder="Rak A, akhir bulan" />
            </div>
            <SubmitButton className="btn-primary w-full" icon={<Plus aria-hidden className="size-4" />}>Mulai hitung</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
