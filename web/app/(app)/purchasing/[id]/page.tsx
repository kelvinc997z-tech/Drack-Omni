import { Ban, ClipboardList, Coins, History, PackageCheck, PackagePlus, Save, Send, Truck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { poStatusAction, receivePoAction, saveDraftAction } from "@/app/inventory-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PoStatusBadge } from "@/components/inventory/badges";
import { PoLineForm } from "@/components/inventory/po-line-form";
import { canPlace, PoApprovalPanel, PoApprovalTag } from "@/components/inventory/po-approval";
import { PoPayments } from "@/components/inventory/po-payments";
import { PoSendButtons } from "@/components/inventory/po-send-buttons";
import { DropshipOrders } from "@/components/inventory/dropship-panel";
import { Gs1ReceiveScan } from "@/components/inventory/gs1-receive-scan";
import { PoLandedCosts } from "@/components/inventory/po-landed-costs";
import { isTracked } from "@/lib/inventory/lots";
import { baseUnitOf, describeLineQty, lineValue, packCostOf, purchaseUnitsOf } from "@/lib/inventory/uom";
import { PoTaxCard } from "@/components/sales/po-tax-card";
import { Card, Empty, PageHeader, ProductCell, Stat, StatRow } from "@/components/ui";
import { taxOf } from "@/lib/sales/store";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { businessNameOf } from "@/lib/auth/tenants";
import { getDB } from "@/lib/data";
import { dateOnly, dateTime, number, rupiah } from "@/lib/format";
import { poPayable } from "@/lib/inventory/payables";
import { mailtoLink, poMessage, poSubject, waLink } from "@/lib/inventory/po-send";
import { poTotal, remainingOf } from "@/lib/inventory/purchasing";
import { list } from "@/lib/inventory/store";
import { PRICE_SOURCE_LABEL, suggestedCost } from "@/lib/inventory/supplier-prices";
import { EMAIL_RE, termsLabel, waNumberOf } from "@/lib/inventory/supplier-profile";

const VIA_LABEL = { whatsapp: "WhatsApp", email: "email", manual: "ditandai manual" } as const;

export default async function PurchaseOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { role, tenantId, session } = await requireAccess("inventory.adjust");
  const db = await getDB();
  const po = list(db, "purchaseOrders").find((p) => p.id === id);
  if (!po) notFound();
  const suppliers = list(db, "suppliers");
  const supplier = suppliers.find((s) => s.id === po.supplierId);
  const product = (sku: string) => db.products.find((p) => p.sku === sku);
  const whName = (w: string) => db.warehouses.find((x) => x.id === w)?.name ?? w;
  const draft = po.status === "draft";
  // Purchase approval (lib/approvals.ts): while it is needed and not granted, "Pesan" is replaced by the approval card.
  const placeable = canPlace(db, po);
  const receivable = po.status === "ordered" || po.status === "partial";
  const physical = db.products.filter((p) => !p.bundle?.length);
  const trackedLines = po.lines.some((l) => isTracked(db, l.sku));
  const preferred = new Set(supplier?.skus ?? []);
  const ordered = [...physical.filter((p) => preferred.has(p.sku)), ...physical.filter((p) => !preferred.has(p.sku))];
  const totalQty = po.lines.reduce((a, l) => a + l.qty, 0);
  const received = po.lines.reduce((a, l) => a + l.receivedQty, 0);
  const business = businessNameOf(tenantId) || db.settings.businessName || "Toko kami";
  const message = poMessage(db, po, supplier, business);
  const wa = supplier && waNumberOf(supplier);
  const email = supplier?.email && EMAIL_RE.test(supplier.email) ? supplier.email : null;
  const finance = can(role, "finance.view");
  const payable = finance && po.status !== "draft" ? poPayable(db, po) : null;
  const lineOptions = ordered.map((p) => {
    const c = suggestedCost(db, po.supplierId, p.sku);
    return { sku: p.sku, name: p.name, unitCost: c.unitCost, sourceLabel: PRICE_SOURCE_LABEL[c.source], minQty: supplier?.prices?.find((x) => x.sku === p.sku)?.minQty, base: baseUnitOf(p), units: purchaseUnitsOf(p) };
  });

  return (
    <>
      <PageHeader
        title={<span className="font-mono">{po.number}</span>}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <PoStatusBadge status={po.status} />
            <PoApprovalTag db={db} po={po} />
            {supplier ? <Link href={`/purchasing/suppliers/${supplier.id}`} className="text-primary hover:underline">{supplier.name}</Link> : "Pemasok dihapus"} · ke {whName(po.warehouseId)}
            {po.sentAt && <span className="tag bg-info-soft text-info">Dikirim ke pemasok {dateTime(po.sentAt)}{po.sentVia ? ` (${VIA_LABEL[po.sentVia]})` : ""}</span>}
          </span>
        }
        back={{ href: "/purchasing", label: "Semua PO" }}
        actions={
          <ActionForm action={poStatusAction} className="flex flex-wrap gap-2" confirm={draft ? undefined : po.status === "partial" ? "Tutup PO ini? Sisa barang tidak akan ditunggu lagi." : "Batalkan PO ini?"}>
            <input type="hidden" name="id" value={po.id} />
            {draft && placeable && (
              <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-9">
                <input type="checkbox" name="sent" value="1" className="size-4 accent-primary" />
                Sudah saya kirim ke pemasok
              </label>
            )}
            {draft && placeable && <SubmitButton name="op" value="place" icon={<Send aria-hidden className="size-4" />}>Pesan ke pemasok</SubmitButton>}
            {draft && !placeable && <a href="#persetujuan" className="btn">Perlu persetujuan sebelum dipesan</a>}
            {(draft || po.status === "ordered") && <SubmitButton name="op" value="cancel" className="btn-ghost" icon={<Ban aria-hidden className="size-4" />}>Batalkan PO</SubmitButton>}
            {po.status === "partial" && <SubmitButton name="op" value="cancel" className="btn" icon={<Ban aria-hidden className="size-4" />}>Tutup PO</SubmitButton>}
          </ActionForm>
        }
      />
      <StatRow>
        <Stat label="Total PO" value={rupiah(poTotal(po))} />
        <Stat label="Unit diterima" value={`${number(received)} / ${number(totalQty)}`} tone={po.status === "received" ? "good" : "default"} />
        <Stat label="Dipesan" value={po.orderedAt ? dateOnly(po.orderedAt) : "Belum"} />
        <Stat label="Perkiraan tiba" value={po.expectedAt ? dateOnly(po.expectedAt) : "-"} hint={supplier ? `Lead time ${supplier.leadTimeDays} hari · ${termsLabel(po.termsDays ?? supplier.paymentTermsDays)}` : undefined} />
      </StatRow>

      <PoApprovalPanel db={db} po={po} actor={{ userId: session.userId, name: session.name || session.email, role }} total={poTotal(po)} />

      {po.status !== "cancelled" && po.lines.length > 0 && (
        <Card
          icon={<Send />}
          title="Kirim ke pemasok"
          description={draft ? "Pratinjau. Harga dan jumlah mengikuti draft yang tersimpan." : po.sentAt ? `Sudah dikirim ${dateTime(po.sentAt)}. Kirim ulang bila ada perubahan.` : "Belum ditandai terkirim. WhatsApp dan email terbuka di perangkat Anda dengan pesan terisi."}
          className="mt-4"
          actions={
            <PoSendButtons
              poId={po.id}
              printHref={`/purchasing/${po.id}/print`}
              supplierHref={supplier ? `/purchasing/suppliers/${supplier.id}` : "/purchasing/suppliers"}
              wa={wa ? waLink(wa, message) : null}
              mail={email ? mailtoLink(email, poSubject(po, business), message) : null}
            />
          }
        >
          <details className="group px-4 py-3 md:px-5">
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-primary md:min-h-8">Lihat isi pesan</summary>
            <pre className="mt-2 overflow-x-auto rounded-md soft-inset p-3 font-sans text-sm whitespace-pre-wrap">{message}</pre>
          </details>
        </Card>
      )}

      {po.dropship ? (
        <DropshipOrders db={db} po={po} canRecord className="mt-4" icon={<Truck />} />
      ) : draft ? (
        <div className="mt-4 grid items-start gap-4 xl:grid-cols-3">
          <Card icon={<ClipboardList />} title="Barang & harga beli" description="Ubah jumlah ke 0 untuk menghapus baris. Simpan sebelum memesan." className="xl:col-span-2">
            <ActionForm action={saveDraftAction} inlineError>
              <input type="hidden" name="id" value={po.id} />
              {po.lines.length === 0 ? (
                <Empty icon={<PackagePlus aria-hidden />} title="Belum ada barang">Tambahkan barang dari formulir di samping.</Empty>
              ) : (
                <div className="overflow-x-auto">
                  <table className="table">
                    <thead><tr><th>Produk</th><th className="num">Jumlah</th><th className="num">Harga beli per satuan (Rp)</th><th className="num">Subtotal (Rp)</th><th>Daftar harga</th></tr></thead>
                    <tbody>
                      {po.lines.map((l) => {
                        const listed = supplier?.prices?.find((x) => x.sku === l.sku);
                        const below = listed?.minQty && l.qty < listed.minQty;
                        // Lines bought per purchase unit are edited in that unit (qty and price per karton).
                        const packed = !!(l.uom && l.uomFactor && l.qty % l.uomFactor === 0);
                        const unitLabel = packed ? l.uom! : baseUnitOf(product(l.sku));
                        return (
                          <tr key={l.sku}>
                            <td className="min-w-52"><ProductCell name={product(l.sku)?.name ?? l.sku} sku={l.sku} /></td>
                            <td className="num">
                              <label className="sr-only" htmlFor={`q-${l.sku}`}>Jumlah {l.sku}</label>
                              {packed && <input type="hidden" name={`uom:${l.sku}`} value={l.uom} />}
                              <input id={`q-${l.sku}`} name={`qty:${l.sku}`} type="number" inputMode="numeric" min={0} defaultValue={packed ? l.qty / l.uomFactor! : l.qty} className="input w-24 text-right tabular-nums" />
                              <div className="mt-1 text-xs text-muted">{packed ? describeLineQty(db, l) : unitLabel}</div>
                              {below ? <div className="mt-1 text-xs text-warning">Min. order {number(listed.minQty!)}</div> : null}
                            </td>
                            <td className="num"><label className="sr-only" htmlFor={`c-${l.sku}`}>Harga beli {l.sku}</label><input id={`c-${l.sku}`} name={`cost:${l.sku}`} type="number" inputMode="numeric" min={0} defaultValue={packed ? packCostOf(l) : Math.round(l.unitCost)} className="input w-32 text-right tabular-nums" /><div className="mt-1 text-xs text-muted">per {unitLabel}</div></td>
                            <td className="num">{number(lineValue(l.qty, l.unitCost))}</td>
                            <td className="min-w-40 text-xs">
                              {listed && listed.unitCost === l.unitCost ? (
                                <span className="text-muted">Sesuai daftar harga</span>
                              ) : (
                                <label className="flex min-h-11 items-center gap-2 md:min-h-8">
                                  <input type="checkbox" name="savePrice" value={l.sku} className="size-4 accent-primary" />
                                  {listed ? `Ganti ${rupiah(listed.unitCost)}` : "Simpan ke daftar harga"}
                                </label>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="grid gap-3 border-t border-border p-4 sm:grid-cols-3 md:p-5">
                <div>
                  <label htmlFor="d-sup" className="label">Pemasok</label>
                  <select id="d-sup" name="supplierId" defaultValue={po.supplierId} className="input w-full">{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                </div>
                <div>
                  <label htmlFor="d-wh" className="label">Gudang tujuan</label>
                  <select id="d-wh" name="warehouseId" defaultValue={po.warehouseId} className="input w-full">{db.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
                </div>
                <div>
                  <label htmlFor="d-note" className="label">Catatan</label>
                  <input id="d-note" name="note" defaultValue={po.note} className="input w-full" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-3">
                  <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8">
                    <input type="checkbox" name="reprice" value="1" className="size-4 accent-primary" />
                    Isi ulang harga dari daftar harga pemasok
                  </label>
                  <SubmitButton className="btn" icon={<Save aria-hidden className="size-4" />}>Simpan draft</SubmitButton>
                </div>
              </div>
            </ActionForm>
          </Card>
          <Card icon={<PackagePlus />} title="Tambah barang" description={supplier?.skus.length ? `SKU langganan ${supplier.name} tampil paling atas.` : undefined}>
            <PoLineForm poId={po.id} options={lineOptions} supplierName={supplier?.name ?? "pemasok"} />
          </Card>
        </div>
      ) : (
        <Card
          icon={<PackageCheck />}
          title={receivable ? "Terima barang" : "Barang"}
          description={receivable ? "Isi jumlah yang datang. Stok masuk ke gudang yang dipilih dan HPP dihitung ulang (rata-rata tertimbang)." : undefined}
          className="mt-4"
        >
          {receivable && trackedLines && <Gs1ReceiveScan formId="po-receive" items={po.lines.map((l) => ({ sku: l.sku, barcode: product(l.sku)?.barcode }))} />}
          <ActionForm action={receivePoAction} id="po-receive" inlineError>
            <input type="hidden" name="id" value={po.id} />
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr><th>Produk</th><th className="num">Dipesan</th><th className="num">Diterima</th><th className="num">Sisa</th><th className="num">Harga beli (Rp)</th>{receivable && <th className="num">Terima sekarang</th>}{receivable && trackedLines && <th>Lot &amp; kedaluwarsa</th>}</tr>
                </thead>
                <tbody>
                  {po.lines.map((l) => {
                    const rest = remainingOf(l);
                    const base = baseUnitOf(product(l.sku));
                    const pack = l.uom && l.uomFactor && l.uomFactor > 1 ? { name: l.uom, factor: l.uomFactor } : null;
                    const restPacks = pack ? Math.floor(rest / pack.factor) : 0;
                    const tracked = isTracked(db, l.sku);
                    return (
                      <tr key={l.sku}>
                        <td className="min-w-52"><ProductCell name={product(l.sku)?.name ?? l.sku} sku={l.sku} /></td>
                        <td className="num whitespace-nowrap">{pack ? describeLineQty(db, l) : number(l.qty)}</td>
                        <td className="num">{number(l.receivedQty)}</td>
                        <td className={`num ${rest ? "font-semibold" : "text-muted"}`}>{number(rest)}</td>
                        <td className="num whitespace-nowrap">{pack ? <>{number(packCostOf(l))}/{pack.name}<div className="text-xs text-muted">{number(Math.round(l.unitCost))}/{base}</div></> : number(l.unitCost)}</td>
                        {receivable && (
                          <td className="num">
                            {pack ? (
                              <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                                <input type="hidden" name={`fac:${l.sku}`} value={pack.factor} />
                                <label className="sr-only" htmlFor={`ru-${l.sku}`}>Terima {l.sku} dalam {pack.name}</label>
                                <input id={`ru-${l.sku}`} name={`rcvu:${l.sku}`} type="number" inputMode="numeric" min={0} max={restPacks} defaultValue={restPacks} disabled={!rest} className="input w-20 text-right tabular-nums" />
                                <span className="text-xs text-muted">{pack.name} +</span>
                                <label className="sr-only" htmlFor={`r-${l.sku}`}>Terima {l.sku} dalam {base} lepas</label>
                                <input id={`r-${l.sku}`} name={`rcv:${l.sku}`} type="number" inputMode="numeric" min={0} defaultValue={rest - restPacks * pack.factor} disabled={!rest} className="input w-20 text-right tabular-nums" />
                                <span className="text-xs text-muted">{base}</span>
                              </div>
                            ) : (
                              <>
                                <label className="sr-only" htmlFor={`r-${l.sku}`}>Terima {l.sku}</label>
                                <input id={`r-${l.sku}`} name={`rcv:${l.sku}`} type="number" inputMode="numeric" min={0} max={rest} defaultValue={rest} disabled={!rest} className="input w-24 text-right tabular-nums" />
                              </>
                            )}
                          </td>
                        )}
                        {receivable && trackedLines && (
                          <td className="min-w-64">
                            {tracked && rest > 0 ? (
                              <div className="flex flex-wrap gap-2">
                                <div>
                                  <label className="sr-only" htmlFor={`lot-${l.sku}`}>No. lot {l.sku}</label>
                                  <input id={`lot-${l.sku}`} name={`lot:${l.sku}`} placeholder="No. lot" autoComplete="off" className="input w-32 font-mono uppercase" />
                                </div>
                                <div>
                                  <label className="sr-only" htmlFor={`exp-${l.sku}`}>Kedaluwarsa {l.sku}</label>
                                  <input id={`exp-${l.sku}`} name={`exp:${l.sku}`} type="date" className="input w-40" />
                                </div>
                              </div>
                            ) : tracked ? null : <span className="text-xs text-muted">Tidak dilacak</span>}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {receivable && (
              <div className="flex flex-wrap items-end gap-3 border-t border-border p-4 md:p-5">
                <div className="min-w-44 flex-1 sm:flex-none">
                  <label htmlFor="r-wh" className="label">Masuk ke gudang</label>
                  <select id="r-wh" name="warehouseId" defaultValue={po.warehouseId} className="input w-full">{db.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
                </div>
                <div className="min-w-44 flex-1">
                  <label htmlFor="r-note" className="label">Catatan <span className="font-normal text-muted">(opsional)</span></label>
                  <input id="r-note" name="note" className="input w-full" placeholder="No. surat jalan, kondisi barang" />
                </div>
                <SubmitButton className="btn-primary max-sm:w-full" icon={<PackagePlus aria-hidden className="size-4" />}>Terima barang</SubmitButton>
              </div>
            )}
          </ActionForm>
        </Card>
      )}

      {payable && <PoPayments payable={payable} canManage={can(role, "finance.manage")} />}
      {can(role, "inventory.valuation") && !po.dropship && po.receipts.length > 0 && <PoLandedCosts db={db} po={po} icon={<Coins />} />}
      {can(role, "tax.view") && po.status !== "draft" && po.status !== "cancelled" && <PoTaxCard po={po} defaultRate={taxOf(db).rate} canEdit={can(role, "sales.config")} />}

      <Card icon={<History />} title="Riwayat penerimaan" className="mt-4">
        {po.receipts.length === 0 ? (
          <Empty title="Belum ada barang diterima">{receivable ? "Catat kedatangan barang lewat formulir di atas." : draft ? "Pesan PO ke pemasok, lalu terima barangnya di sini." : "PO ini ditutup tanpa penerimaan."}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Waktu</th><th>Gudang</th><th>Barang</th><th>Catatan</th><th className="num">Unit</th></tr></thead>
              <tbody>
                {[...po.receipts].reverse().map((r) => (
                  <tr key={r.id}>
                    <td className="text-xs whitespace-nowrap text-muted">{dateTime(r.at)}</td>
                    <td className="text-xs whitespace-nowrap">{whName(r.warehouseId)}</td>
                    <td className="text-xs">{r.lines.map((l) => <div key={l.sku}><span className="code">{l.sku}</span> × {number(l.qty)}{l.lotNo ? <span className="text-muted"> · lot <span className="code">{l.lotNo}</span>{l.expiry ? `, exp ${l.expiry}` : ""}</span> : null}</div>)}{r.dropship ? <div className="text-muted">Resi <span className="code">{r.dropship.trackingNo}</span></div> : null}</td>
                    <td className="text-xs text-muted">{r.note || "-"}</td>
                    <td className="num font-semibold text-success">+{number(r.lines.reduce((a, l) => a + l.qty, 0))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {po.note && <p className="mt-4 text-sm text-muted">Catatan PO: {po.note}</p>}
      {supplier && <p className="mt-2 text-sm text-muted">Kontak pemasok: {[supplier.contact, supplier.phone, supplier.email].filter(Boolean).join(" · ") || "-"} · <Link href={`/purchasing/suppliers/${supplier.id}`} className="text-primary hover:underline">Profil pemasok</Link></p>}
    </>
  );
}
