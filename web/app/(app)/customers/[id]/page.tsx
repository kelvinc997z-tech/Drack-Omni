import { History, Link2, MapPin, Pencil, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addAddressAction, adjustPointsAction, deleteCustomerAction, linkBuyerAction, removeAddressAction, unlinkBuyerAction, updateCustomerAction } from "@/app/sales-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Tag } from "@/components/sales/bits";
import { Card, ChannelBadge, Empty, PageHeader, Stat, StatRow, StatusBadge } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { dateOnly, number, rupiah } from "@/lib/format";
import { isManual, orderChannel, orderStoreName } from "@/lib/fulfilment/common";
import { customerStats, displayPhone, marketplaceKey, ordersOfCustomer, SEGMENT_LABEL, termsOfCustomer } from "@/lib/sales/customers";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE, invoiceStatus, outstandingOf } from "@/lib/sales/invoices";
import { loyaltyOf, salesList } from "@/lib/sales/store";

export const metadata = { title: "Pelanggan | Drack Omni" };

export default async function CustomerDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { role } = await requireAccess("customers.view");
  const db = await getDB();
  const c = salesList(db, "customers").find((x) => x.id === id);
  if (!c) notFound();
  const s = customerStats(db, c);
  const groups = salesList(db, "groups");
  const group = groups.find((g) => g.id === c.groupId);
  const pricelist = group?.pricelistId ? salesList(db, "pricelists").find((p) => p.id === group.pricelistId) : undefined;
  const history = ordersOfCustomer(db, c).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const invoices = salesList(db, "invoices").filter((i) => i.customerId === c.id && !i.voidedAt).sort((a, b) => b.issueDate.localeCompare(a.issueDate));
  const manage = can(role, "customers.manage");
  const config = can(role, "sales.config");
  const billing = can(role, "invoices.manage");
  const loyalty = loyaltyOf(db);
  // Marketplace buyers: the masked identity the order carries, not yet linked to anyone.
  const linked = new Set(salesList(db, "customers").flatMap((x) => x.marketplaceIds ?? []));
  const first = c.name.split(/\s+/)[0]!.toLowerCase();
  const buyers = [...new Map(db.orders.filter((o) => !isManual(o)).map((o) => [marketplaceKey(o), o])).values()]
    .filter((o) => !linked.has(marketplaceKey(o)))
    .sort((a, b) => Number(b.buyerName.toLowerCase().startsWith(first)) - Number(a.buyerName.toLowerCase().startsWith(first)) || a.buyerName.localeCompare(b.buyerName))
    .slice(0, 150);
  const storeName = (key: string) => db.stores.find((x) => x.id === key.split("|")[0])?.name ?? "Marketplace";

  return (
    <>
      <PageHeader
        title={c.name}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <Tag tone="bg-primary-soft text-primary">{SEGMENT_LABEL[s.segment]}</Tag>
            {group ? `Grup ${group.name}${pricelist ? ` · ${pricelist.name}` : ""}` : "Tanpa grup"}
            {` · Tempo ${termsOfCustomer(db, c.id)} hari`}
            {c.tags.map((t) => <Tag key={t} tone="bg-surface-3 text-neutral-strong">{t}</Tag>)}
          </span>
        }
        back={{ href: "/customers", label: "Semua pelanggan" }}
        actions={can(role, "quotes.manage") ? <Link href={`/sales/quotes/new?customer=${c.id}`} className="btn-primary">Buat penawaran</Link> : undefined}
      />
      <StatRow className="mb-4 md:mb-5">
        <Stat label="Total belanja" value={rupiah(s.spend)} hint="Tanpa ongkir dan PPN" />
        <Stat label="Pesanan" value={number(s.orders)} hint={s.orders ? `Rata-rata ${rupiah(s.average)}` : "Belum ada"} />
        <Stat label="Pembelian terakhir" value={s.lastAt ? dateOnly(s.lastAt) : "-"} hint={s.channels.length ? `Lewat ${s.channels.join(", ")}` : undefined} />
        <Stat label="Poin" value={number(s.points)} hint={loyalty.enabled ? `Senilai ${rupiah(s.points * loyalty.pointValue)}` : "Program poin nonaktif"} />
        <Stat label="Piutang" value={rupiah(s.receivable)} tone={s.receivable ? "warn" : "default"} />
      </StatRow>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-4">
          <Card icon={<History />} title="Riwayat pembelian" description="Semua channel: pesanan manual, kasir, penawaran, servis, dan pembeli marketplace yang ditautkan.">
            {history.length === 0 ? (
              <Empty title="Belum ada pesanan">Pesanan manual atau transaksi kasir dengan nomor HP pelanggan ini akan muncul di sini.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="table table-hover">
                  <thead><tr><th>Tanggal</th><th>Pesanan</th><th>Channel</th><th>Status</th><th className="num">Total (Rp)</th></tr></thead>
                  <tbody>
                    {history.slice(0, 50).map((o) => {
                      const ch = orderChannel(db, o);
                      return (
                        <tr key={o.id}>
                          <td className="text-xs whitespace-nowrap text-muted">{dateOnly(o.createdAt)}</td>
                          <td><Link href={`/orders/${o.id}`} className="code whitespace-nowrap text-primary hover:underline">{o.externalOrderId}</Link></td>
                          <td className="text-sm whitespace-nowrap">{ch && <ChannelBadge channel={ch} compact />} {orderStoreName(db, o)}</td>
                          <td><StatusBadge status={o.status} /></td>
                          <td className="num">{number(o.total)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="Faktur" description={billing ? undefined : "Hanya Owner/Admin yang membuat faktur dan mencatat pembayaran."}>
            {invoices.length === 0 ? (
              <Empty title="Belum ada faktur">Faktur dibuat dari pesanan yang dijual dengan tempo.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Faktur</th><th>Jatuh tempo</th><th>Status</th><th className="num">Total (Rp)</th><th className="num">Sisa (Rp)</th></tr></thead>
                  <tbody>
                    {invoices.map((i) => {
                      const st = invoiceStatus(i, today);
                      return (
                        <tr key={i.id}>
                          <td>{billing ? <Link href={`/sales/invoices/${i.id}`} className="code whitespace-nowrap text-primary hover:underline">{i.number}</Link> : <span className="code">{i.number}</span>}</td>
                          <td className="text-xs whitespace-nowrap">{dateOnly(`${i.dueDate}T12:00:00+07:00`)}</td>
                          <td><Tag tone={INVOICE_STATUS_TONE[st]}>{INVOICE_STATUS_LABEL[st]}</Tag></td>
                          <td className="num">{number(i.total)}</td>
                          <td className="num font-semibold">{number(outstandingOf(i))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card icon={<Link2 />} title="Pembeli marketplace" description="Marketplace menyamarkan data pembeli. Tautkan nama pembeli yang Anda yakini orang yang sama; tidak ada data tambahan yang disimpan.">
            {(c.marketplaceIds ?? []).length > 0 && (
              <ul className="divide-y divide-border">
                {c.marketplaceIds!.map((k) => (
                  <li key={k} className="flex items-center justify-between gap-3 px-4 py-2 md:px-5">
                    <span className="text-sm">{k.split("|")[1]} <span className="text-muted">· {storeName(k)}</span></span>
                    {manage && (
                      <ActionForm action={unlinkBuyerAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="key" value={k} />
                        <SubmitButton className="btn-ghost btn-sm">Lepas</SubmitButton>
                      </ActionForm>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {manage ? (
              buyers.length ? (
                <ActionForm action={linkBuyerAction} inlineError className="flex flex-wrap items-end gap-2 border-t border-border p-4 md:p-5">
                  <input type="hidden" name="id" value={c.id} />
                  <div className="min-w-0 flex-1">
                    <label htmlFor="mk" className="label">Pembeli</label>
                    <select id="mk" name="key" className="input w-full" defaultValue="">
                      <option value="">Pilih nama pembeli…</option>
                      {buyers.map((o) => <option key={marketplaceKey(o)} value={marketplaceKey(o)}>{o.buyerName} · {storeName(marketplaceKey(o))} · {o.buyerCity}</option>)}
                    </select>
                  </div>
                  <SubmitButton className="btn">Tautkan</SubmitButton>
                </ActionForm>
              ) : (
                <Empty>Semua pembeli marketplace sudah ditautkan.</Empty>
              )
            ) : !(c.marketplaceIds ?? []).length ? (
              <Empty>Belum ada yang ditautkan.</Empty>
            ) : null}
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card icon={<Pencil />} title="Data pelanggan">
            <ActionForm action={updateCustomerAction} inlineError className="space-y-3 p-4 md:p-5">
              <input type="hidden" name="id" value={c.id} />
              <fieldset disabled={!manage} className="space-y-3">
                <div><label htmlFor="c-name" className="label">Nama</label><input id="c-name" name="name" defaultValue={c.name} required className="input w-full" /></div>
                <div><label htmlFor="c-phone" className="label">No. HP / WhatsApp</label><input id="c-phone" name="phone" type="tel" defaultValue={c.phone ? displayPhone(c.phone) : ""} className="input w-full" /></div>
                <div><label htmlFor="c-email" className="label">Email</label><input id="c-email" name="email" type="email" defaultValue={c.email} className="input w-full" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="c-group" className="label">Grup</label>
                    <select id="c-group" name="groupId" defaultValue={c.groupId ?? ""} className="input w-full">
                      <option value="">Tanpa grup</option>
                      {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                    </select>
                  </div>
                  <div><label htmlFor="c-terms" className="label">Tempo (hari)</label><input id="c-terms" name="termsDays" inputMode="numeric" defaultValue={c.termsDays ?? ""} placeholder={`Grup: ${group?.termsDays ?? 0}`} className="input w-full" /></div>
                </div>
                <div><label htmlFor="c-tags" className="label">Tag</label><input id="c-tags" name="tags" defaultValue={c.tags.join(", ")} className="input w-full" /></div>
                <div><label htmlFor="c-npwp" className="label">NPWP / NIK <span className="font-normal text-muted">(untuk faktur pajak)</span></label><input id="c-npwp" name="npwp" inputMode="numeric" defaultValue={c.npwp ?? ""} className="input w-full" /></div>
                <div><label htmlFor="c-note" className="label">Catatan</label><textarea id="c-note" name="note" rows={2} defaultValue={c.note} className="input w-full py-2" /></div>
              </fieldset>
              {manage && <SubmitButton className="btn w-full">Simpan perubahan</SubmitButton>}
            </ActionForm>
          </Card>

          <Card icon={<MapPin />} title="Alamat" description={`${c.addresses.length} alamat`}>
            {c.addresses.length === 0 ? (
              <Empty>Belum ada alamat. Alamat dari pesanan manual tersimpan otomatis.</Empty>
            ) : (
              <ul className="divide-y divide-border">
                {c.addresses.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 px-4 py-3 text-sm md:px-5">
                    <div className="min-w-0">
                      <p className="font-semibold">{a.label}{a.recipient ? ` · ${a.recipient}` : ""}</p>
                      <p>{a.address}{a.city ? `, ${a.city}` : ""}</p>
                      {a.phone && <p className="text-muted">{displayPhone(a.phone)}</p>}
                    </div>
                    {manage && (
                      <ActionForm action={removeAddressAction} confirm="Hapus alamat ini?">
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="addressId" value={a.id} />
                        <SubmitButton className="btn-ghost btn-icon" aria-label={`Hapus alamat ${a.label}`} icon={<Trash2 aria-hidden className="size-4" />}>{null}</SubmitButton>
                      </ActionForm>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {manage && (
              <details className="border-t border-border">
                <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-semibold text-primary md:px-5">Tambah alamat</summary>
                <ActionForm action={addAddressAction} inlineError className="grid grid-cols-2 gap-3 px-4 pb-4 md:px-5">
                  <input type="hidden" name="id" value={c.id} />
                  <div><label htmlFor="a-label" className="label">Label</label><input id="a-label" name="label" placeholder="Kantor" className="input w-full" /></div>
                  <div><label htmlFor="a-rec" className="label">Penerima</label><input id="a-rec" name="recipient" defaultValue={c.name} className="input w-full" /></div>
                  <div className="col-span-2"><label htmlFor="a-addr" className="label">Alamat</label><textarea id="a-addr" name="address" rows={2} required className="input w-full py-2" /></div>
                  <div><label htmlFor="a-city" className="label">Kota</label><input id="a-city" name="city" className="input w-full" /></div>
                  <div><label htmlFor="a-phone" className="label">No. HP</label><input id="a-phone" name="phone" type="tel" className="input w-full" /></div>
                  <SubmitButton className="btn col-span-2">Simpan alamat</SubmitButton>
                </ActionForm>
              </details>
            )}
          </Card>

          {config && (
            <Card icon={<Star />} title="Sesuaikan poin" description="Untuk bonus atau koreksi. Poin dari belanja dihitung otomatis.">
              <ActionForm action={adjustPointsAction} inlineError className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 p-4 md:p-5">
                <input type="hidden" name="id" value={c.id} />
                <div><label htmlFor="p-delta" className="label">Poin (+/−)</label><input id="p-delta" name="delta" inputMode="numeric" placeholder="50" className="input w-full" /></div>
                <div><label htmlFor="p-note" className="label">Alasan</label><input id="p-note" name="note" placeholder="Bonus ulang tahun" className="input w-full" /></div>
                <SubmitButton className="btn col-span-2">Simpan poin</SubmitButton>
              </ActionForm>
            </Card>
          )}

          {manage && history.length === 0 && invoices.length === 0 && (
            <ActionForm action={deleteCustomerAction} confirm={`Hapus pelanggan ${c.name}?`}>
              <input type="hidden" name="id" value={c.id} />
              <SubmitButton className="btn-danger w-full" icon={<Trash2 aria-hidden className="size-4" />}>Hapus pelanggan</SubmitButton>
            </ActionForm>
          )}
        </div>
      </div>
    </>
  );
}
