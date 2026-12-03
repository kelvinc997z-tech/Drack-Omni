import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteLandedCostAction, landedCostPaymentAction, postLandedCostAction } from "@/app/stock-pro-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PayStatusBadge } from "@/components/inventory/badges";
import { LandedCostForm } from "@/components/inventory/landed-cost-form";
import { LC_STEPS } from "@/components/inventory/landed-cost-steps";
import { Stepper } from "@/components/stepper";
import { Card, Empty, PageHeader, ProductCell, Stat, StatRow } from "@/components/ui";
import { getAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { dateOnly, dateTime, number, rupiah } from "@/lib/format";
import { effectiveMethod, lcAllocation, lcBases, lcPayable, lcTotal, LC_KIND_LABEL, LC_METHOD_LABEL, listLandedCosts } from "@/lib/inventory/landed-costs";
import { today } from "@/lib/inventory/lots";
import { PAY_METHOD_LABEL, PAY_METHODS } from "@/lib/inventory/payables";

export default async function LandedCostDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDB();
  const lc = listLandedCosts(db).find((x) => x.id === id);
  if (!lc) notFound();
  const role = (await getAccess())?.role;
  const draft = lc.status === "draft";
  const alloc = lcAllocation(db, lc);
  const fellBack = effectiveMethod(lcBases(db, lc.poIds), lc.method) !== lc.method;
  const total = lcTotal(lc);
  const pay = lcPayable(lc);
  const product = (sku: string) => db.products.find((p) => p.sku === sku);
  const poNumber = (pid: string) => db.purchaseOrders?.find((p) => p.id === pid)?.number ?? "PO dihapus";
  const vendor = lc.vendorId ? db.suppliers?.find((s) => s.id === lc.vendorId) : undefined;
  const allocated = alloc.lines.reduce((a, l) => a + l.amount, 0);
  const unabsorbed = alloc.lines.filter((l) => l.onHand === 0).reduce((a, l) => a + l.amount, 0);
  const basisLabel = alloc.method === "weight" ? "Berat (gram)" : alloc.method === "value" ? "Nilai diterima (Rp)" : "Unit diterima";

  return (
    <>
      <PageHeader
        title={<span className="font-mono">{lc.number}</span>}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            {draft ? <span className="tag bg-surface-3 text-neutral-strong">Draft</span> : <span className="tag bg-success-soft text-success">Diposting {lc.postedAt ? dateTime(lc.postedAt) : ""}</span>}
            {dateOnly(`${lc.date}T00:00:00+07:00`)} · dibagi menurut {LC_METHOD_LABEL[alloc.method].toLowerCase()}{fellBack ? ` (berat produk kosong, dipakai ${LC_METHOD_LABEL[alloc.method].toLowerCase()})` : ""}
          </span>
        }
        back={{ href: "/landed-costs", label: "Semua biaya tambahan" }}
      />
      {draft && (
        <Card className="mb-4 p-4 md:p-5">
          <Stepper steps={LC_STEPS} current={2} label="Langkah biaya tambahan" />
        </Card>
      )}
      <StatRow>
        <Stat label="Total biaya" value={rupiah(total)} hint={lc.lines.map((l) => `${l.label}: ${rupiah(l.amount)}`).join(" · ")} />
        <Stat label="PO" value={number(lc.poIds.length)} hint={lc.poIds.map(poNumber).join(", ")} />
        <Stat label="SKU terkena" value={number(new Set(alloc.lines.map((l) => l.sku)).size)} />
        <Stat label={draft ? "Tidak terserap (stok habis)" : "Tidak terserap ke HPP"} value={rupiah(unabsorbed)} tone={unabsorbed ? "warn" : "default"} hint={unabsorbed ? "Barangnya sudah terjual semua; HPP tetap" : "Semua masuk HPP"} />
      </StatRow>

      <Card
        className="mt-4"
        title={draft ? "3. Periksa alokasi" : "Alokasi ke HPP"}
        description={draft ? "Pratinjau dengan stok dan HPP saat ini. Belum ada yang berubah sampai diposting." : "Tercatat saat posting: stok, HPP sebelum dan sesudah."}
      >
        {alloc.lines.length === 0 ? (
          <Empty title="Tidak ada barang untuk dibebani">PO yang dipilih belum menerima barang. Ubah draft dan pilih PO lain.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>PO</th><th>Produk</th><th className="num">Diterima</th><th className="num">{basisLabel}</th><th className="num">Bagian biaya (Rp)</th><th className="num">Stok saat {draft ? "ini" : "posting"}</th><th className="num">HPP (Rp)</th></tr></thead>
              <tbody>
                {alloc.lines.map((l) => (
                  <tr key={`${l.poId}|${l.sku}`}>
                    <td className="code text-xs whitespace-nowrap"><Link href={`/purchasing/${l.poId}`} className="text-primary hover:underline">{poNumber(l.poId)}</Link></td>
                    <td className="min-w-48"><ProductCell name={product(l.sku)?.name ?? l.sku} sku={l.sku} href={`/products/${encodeURIComponent(l.sku)}`} thumb={false} /></td>
                    <td className="num">{number(l.qty)}</td>
                    <td className="num text-muted">{number(l.basis)}</td>
                    <td className="num font-semibold">{number(l.amount)}</td>
                    <td className="num">{number(l.onHand)}</td>
                    <td className="num whitespace-nowrap">{l.onHand > 0 ? <>{number(l.costBefore)} <span className="text-muted">→</span> <span className="font-semibold">{number(l.costAfter)}</span></> : <span className="text-xs text-warning">Tetap {number(l.costBefore)}</span>}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={4}>Total</td><td className="num">{number(allocated)}</td><td colSpan={2} /></tr></tfoot>
            </table>
          </div>
        )}
        {draft && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4 md:p-5">
            <p className="max-w-xl text-sm text-muted">Posting menambah bagian biaya ke HPP setiap SKU dan mencatat mutasi &ldquo;Biaya tambahan (HPP)&rdquo;. Setelah diposting biaya ini tidak bisa diubah.</p>
            <div className="flex flex-wrap gap-2">
              <ActionForm action={deleteLandedCostAction} confirm="Hapus draft ini?">
                <input type="hidden" name="id" value={lc.id} />
                <SubmitButton className="btn-ghost">Hapus draft</SubmitButton>
              </ActionForm>
              <ActionForm action={postLandedCostAction} confirm={`Posting ${lc.number}? HPP ${new Set(alloc.lines.map((l) => l.sku)).size} SKU akan berubah.`}>
                <input type="hidden" name="id" value={lc.id} />
                <SubmitButton>4. Posting ke HPP</SubmitButton>
              </ActionForm>
            </div>
          </div>
        )}
      </Card>

      {draft && (
        <Card className="mt-4" title="Ubah draft">
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium text-primary md:px-5">Ubah PO, biaya, atau cara pembagian</summary>
            <LandedCostForm db={db} lc={lc} today={today()} />
          </details>
        </Card>
      )}

      {!draft && lc.vendorId && can(role, "finance.view") && (
        <Card
          className="mt-4"
          title={`Hutang ke ${vendor?.name ?? "vendor"}`}
          description={pay.dueDate ? `Jatuh tempo ${dateOnly(`${pay.dueDate}T12:00:00+07:00`)} (${lc.termsDays ? `tempo ${lc.termsDays} hari` : "tunai"}).` : undefined}
          actions={<PayStatusBadge status={pay.status} overdue={pay.overdue} />}
        >
          <dl className="grid grid-cols-3 gap-4 border-b border-border px-4 py-4 text-sm md:px-5">
            <div><dt className="eyebrow">Total</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{rupiah(pay.total)}</dd></div>
            <div><dt className="eyebrow">Dibayar</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{rupiah(pay.paid)}</dd></div>
            <div><dt className="eyebrow">Sisa</dt><dd className={`mt-1 text-lg font-semibold tabular-nums ${pay.overdue ? "text-danger" : ""}`}>{rupiah(pay.outstanding)}</dd></div>
          </dl>
          {(lc.payments ?? []).length === 0 ? (
            <Empty title="Belum ada pembayaran">Catat pembayaran ke vendor di bawah.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Tanggal</th><th>Metode</th><th>Referensi</th><th className="num">Nominal (Rp)</th></tr></thead>
                <tbody>
                  {lc.payments!.map((p) => (
                    <tr key={p.id}><td className="text-xs">{dateOnly(`${p.date}T12:00:00+07:00`)}<div className="text-muted">{p.createdBy}</div></td><td className="text-xs">{PAY_METHOD_LABEL[p.method]}</td><td className="code text-xs">{p.reference || "-"}</td><td className="num">{number(p.amount)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {can(role, "finance.manage") && pay.outstanding > 0 && (
            <ActionForm action={landedCostPaymentAction} inlineError className="grid gap-3 border-t border-border p-4 sm:grid-cols-4 md:p-5">
              <input type="hidden" name="id" value={lc.id} />
              <div><label htmlFor="lp-date" className="label">Tanggal</label><input id="lp-date" name="date" type="date" defaultValue={today()} max={today()} className="input w-full" /></div>
              <div><label htmlFor="lp-amount" className="label">Nominal (Rp)</label><input id="lp-amount" name="amount" inputMode="numeric" defaultValue={pay.outstanding} className="input w-full tabular-nums" /></div>
              <div><label htmlFor="lp-method" className="label">Metode</label><select id="lp-method" name="method" className="input w-full">{PAY_METHODS.map((m) => <option key={m} value={m}>{PAY_METHOD_LABEL[m]}</option>)}</select></div>
              <div><label htmlFor="lp-ref" className="label">Referensi</label><input id="lp-ref" name="reference" className="input w-full" placeholder="No. transfer" /></div>
              <div className="flex items-end sm:col-span-4"><SubmitButton className="btn">Catat pembayaran</SubmitButton></div>
            </ActionForm>
          )}
        </Card>
      )}

      <Card className="mt-4" title="Rincian biaya">
        <ul className="divide-y divide-border">
          {lc.lines.map((l, i) => (
            <li key={i} className="flex justify-between gap-3 px-4 py-2.5 text-sm md:px-5"><span>{LC_KIND_LABEL[l.kind]}{l.label !== LC_KIND_LABEL[l.kind] ? <span className="text-muted">: {l.label}</span> : null}</span><span className="tabular-nums">{rupiah(l.amount)}</span></li>
          ))}
        </ul>
        <p className="border-t border-border px-4 py-3 text-xs text-muted md:px-5">Dibuat {dateTime(lc.createdAt)} oleh {lc.createdBy}. {vendor ? `Ditagih ${vendor.name}.` : "Dibayar langsung, tanpa hutang."}{lc.note ? ` ${lc.note}` : ""}</p>
      </Card>
    </>
  );
}
