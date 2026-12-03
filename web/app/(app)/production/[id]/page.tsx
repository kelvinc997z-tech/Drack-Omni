import { notFound } from "next/navigation";
import { cancelProductionAction, completeProductionAction } from "@/app/stock-pro-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Stepper } from "@/components/stepper";
import { Card, PageHeader, ProductCell, Stat, StatRow } from "@/components/ui";
import { getDB } from "@/lib/data";
import { dateTime, number, rupiah } from "@/lib/format";
import { fefoPlan, isTracked } from "@/lib/inventory/lots";
import { bomAvailability, bomUnitCost, listBoms, listProductions } from "@/lib/inventory/production";

const STEPS = [
  { label: "Pilih resep", hint: "Resep dan jumlah sudah dipilih." },
  { label: "Cek bahan", hint: "Pastikan semua bahan cukup di gudang ini." },
  { label: "Selesaikan", hint: "Bahan dikurangi dan produk jadi masuk stok dalam satu langkah." },
];

export default async function ProductionDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDB();
  const mo = listProductions(db).find((m) => m.id === id);
  if (!mo) notFound();
  const bom = listBoms(db).find((b) => b.id === mo.bomId);
  const draft = mo.status === "draft";
  const avail = bom ? bomAvailability(db, bom, mo.warehouseId, mo.qty) : null;
  const ready = !!avail && avail.lines.every((l) => l.enough);
  const unitCost = draft && bom ? bomUnitCost(db, bom) : (mo.unitCost ?? 0);
  const p = db.products.find((x) => x.sku === mo.sku);
  const name = (sku: string) => db.products.find((x) => x.sku === sku)?.name ?? sku;
  const tracked = isTracked(db, mo.sku);
  const whName = db.warehouses.find((w) => w.id === mo.warehouseId)?.name ?? mo.warehouseId;

  return (
    <>
      <PageHeader
        title={<span className="font-mono">{mo.number}</span>}
        subtitle={`${name(mo.sku)} × ${number(mo.qty)} di ${whName} · dibuat ${dateTime(mo.createdAt)} oleh ${mo.createdBy}${mo.doneAt ? ` · selesai ${dateTime(mo.doneAt)}` : ""}${mo.status === "cancelled" ? " · dibatalkan" : ""}`}
        back={{ href: "/production", label: "Produksi" }}
      />
      {mo.status !== "cancelled" && (
        <Card className="mb-4 p-4 md:p-5">
          <Stepper steps={STEPS} current={ready ? 2 : 1} complete={mo.status === "done"} label="Langkah produksi" />
        </Card>
      )}
      <StatRow>
        <Stat label="Jumlah" value={number(mo.qty)} />
        <Stat label={draft ? "HPP per unit (perkiraan)" : "HPP per unit"} value={rupiah(unitCost)} hint={bom ? `Bahan + biaya ${rupiah(bom.extraCost)}` : undefined} />
        <Stat label="Total biaya" value={rupiah(unitCost * mo.qty)} />
        <Stat label="Bisa dibuat sekarang" value={avail ? number(bomAvailability(db, bom!, mo.warehouseId).maxProducible) : "-"} tone={draft && !ready ? "danger" : "default"} />
      </StatRow>

      {draft && bom && avail ? (
        <Card className="mt-4" title="Cek bahan" description={ready ? "Semua bahan cukup." : "Ada bahan yang kurang. Tambah stok atau kecilkan jumlah (buat order baru)."}>
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Bahan</th><th className="num">Per unit</th><th className="num">Perlu</th><th className="num">Tersedia</th><th>Lot diambil (FEFO)</th></tr></thead>
              <tbody>
                {avail.lines.map((l) => (
                  <tr key={l.sku} className={l.enough ? "" : "[&>td]:bg-danger-soft/60"}>
                    <td className="min-w-48"><ProductCell name={name(l.sku)} sku={l.sku} href={`/products/${encodeURIComponent(l.sku)}`} thumb={false} /></td>
                    <td className="num">{number(l.perUnit)}</td>
                    <td className="num font-semibold">{number(l.need)}</td>
                    <td className={`num ${l.enough ? "" : "font-semibold text-danger"}`}>{number(l.available)}{!l.enough && <div className="text-xs">kurang {number(l.need - l.available)}</div>}</td>
                    <td className="text-xs">{isTracked(db, l.sku) ? fefoPlan(db, l.sku, mo.warehouseId, l.need).picks.map((x) => `${x.lotNo} × ${x.qty}`).join(", ") || "-" : <span className="text-muted">Tidak dilacak</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ActionForm action={completeProductionAction} inlineError className="flex flex-wrap items-end gap-3 border-t border-border p-4 md:p-5" confirm={`Selesaikan ${mo.number}? Bahan dikurangi dan ${number(mo.qty)} ${p?.name ?? mo.sku} masuk stok.`}>
            <input type="hidden" name="id" value={mo.id} />
            {tracked && (
              <>
                <div><label htmlFor="mo-lot" className="label">No. lot hasil</label><input id="mo-lot" name="lotNo" required autoComplete="off" className="input w-36 font-mono uppercase" /></div>
                <div><label htmlFor="mo-exp" className="label">Kedaluwarsa</label><input id="mo-exp" name="expiry" type="date" required className="input w-40" /></div>
              </>
            )}
            <SubmitButton>Selesaikan produksi</SubmitButton>
          </ActionForm>
          <ActionForm action={cancelProductionAction} confirm="Batalkan order produksi ini?" className="border-t border-border p-4 md:p-5">
            <input type="hidden" name="id" value={mo.id} />
            <SubmitButton className="btn-ghost">Batalkan order</SubmitButton>
          </ActionForm>
        </Card>
      ) : (
        <Card className="mt-4" title="Bahan terpakai">
          {mo.consumed?.length ? (
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Bahan</th><th>Lot</th><th className="num">Jumlah</th><th className="num">HPP saat itu (Rp)</th><th className="num">Nilai (Rp)</th></tr></thead>
                <tbody>
                  {mo.consumed.map((c) => (
                    <tr key={c.sku}>
                      <td className="min-w-48"><ProductCell name={name(c.sku)} sku={c.sku} thumb={false} /></td>
                      <td className="code text-xs">{c.lots?.map((l) => `${l.lotNo} × ${l.qty}`).join(", ") || "-"}</td>
                      <td className="num">{number(c.qty)}</td>
                      <td className="num">{number(c.unitCost)}</td>
                      <td className="num">{number(c.qty * c.unitCost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="p-4 text-sm text-muted md:p-5">{mo.status === "cancelled" ? "Order dibatalkan sebelum diproduksi; stok tidak berubah." : "Resep order ini sudah dihapus."}</p>
          )}
          {mo.lotNo && <p className="border-t border-border px-4 py-3 text-sm md:px-5">Lot hasil <span className="code">{mo.lotNo}</span>{mo.expiry ? `, kedaluwarsa ${mo.expiry}` : ""}</p>}
        </Card>
      )}
    </>
  );
}
