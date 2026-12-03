import { Gift, Star, TicketPercent } from "lucide-react";
import { deletePromoAction, saveLoyaltyAction, savePromoAction, saveVoucherAction, togglePromoAction, toggleVoucherAction } from "@/app/sales-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { HowItWorks } from "@/components/how-it-works";
import { Tag } from "@/components/sales/bits";
import { Card, Empty, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { number, rupiah } from "@/lib/format";
import { inDateRange, voucherUses } from "@/lib/sales/loyalty";
import { loyaltyOf, salesList } from "@/lib/sales/store";

export const metadata = { title: "Promo, voucher & poin | Drack Omni" };

const period = (a: string, b: string) => (!a && !b ? "Tanpa batas waktu" : `${a || "…"} s.d. ${b || "…"}`);

export default async function PromosPage() {
  await requireAccess("sales.config");
  const db = await getDB();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const loyalty = loyaltyOf(db);
  const vouchers = salesList(db, "vouchers");
  const promos = salesList(db, "promos");
  const categories = [...new Set(db.products.map((p) => p.category))].sort();
  const skuName = (sku: string) => db.products.find((p) => p.sku === sku)?.name ?? sku;
  const live = (active: boolean, a: string, b: string) =>
    !active ? <Tag tone="bg-surface-3 text-neutral-strong">Nonaktif</Tag> : inDateRange(today, a, b) ? <Tag tone="bg-success-soft text-success">Berlaku</Tag> : today < a ? <Tag tone="bg-info-soft text-info">Terjadwal</Tag> : <Tag tone="bg-warning-soft text-warning">Berakhir</Tag>;

  return (
    <>
      <PageHeader title="Promo, voucher & poin" subtitle="Berlaku di kasir dan pesanan manual. Pesanan marketplace memakai promo dari marketplace masing-masing." />
      <HowItWorks
        title="Urutan potongan dan aturan gabungan"
        className="mb-4"
        items={[
          "Harga per barang mengikuti daftar harga grup pelanggan.",
          "Satu promo otomatis, yang potongannya paling besar.",
          "Satu kode voucher. Voucher yang tidak boleh digabung menggantikan promo otomatis.",
          "Diskon kasir, lalu tukar poin (dibatasi persen maksimal di bawah).",
          "PPN dihitung dari sisa setelah semua potongan bila usaha PKP. Potongan mengurangi omzet di laporan laba rugi.",
        ]}
      />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-4">
          <Card icon={<TicketPercent />} title="Voucher" description="Kode yang diketik kasir atau admin saat membuat pesanan.">
            {vouchers.length === 0 ? (
              <Empty title="Belum ada voucher">Buat kode pertama di formulir samping.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Kode</th><th>Potongan</th><th>Syarat</th><th>Periode</th><th className="num">Dipakai</th><th>Status</th><th><span className="sr-only">Aksi</span></th></tr></thead>
                  <tbody>
                    {vouchers.map((v) => (
                      <tr key={v.id}>
                        <td className="code font-semibold">{v.code}</td>
                        <td className="text-sm whitespace-nowrap">{v.kind === "percent" ? `${v.value}%${v.maxDiscount ? `, maks ${rupiah(v.maxDiscount)}` : ""}` : rupiah(v.value)}</td>
                        <td className="min-w-48 text-xs text-muted">
                          {v.minSpend ? `Min. ${rupiah(v.minSpend)}` : "Tanpa minimum"}
                          {v.maxUsesPerCustomer ? ` · ${v.maxUsesPerCustomer}× per pelanggan` : ""}
                          {v.categories.length ? ` · Kategori ${v.categories.join(", ")}` : ""}
                          {v.skus.length ? ` · SKU ${v.skus.join(", ")}` : ""}
                          {v.stackable ? " · Bisa digabung promo" : ""}
                        </td>
                        <td className="text-xs whitespace-nowrap">{period(v.startDate, v.endDate)}</td>
                        <td className="num">{number(voucherUses(db, v.code))}{v.maxUses ? ` / ${number(v.maxUses)}` : ""}</td>
                        <td>{live(v.active, v.startDate, v.endDate)}</td>
                        <td>
                          <ActionForm action={toggleVoucherAction}>
                            <input type="hidden" name="id" value={v.id} />
                            <SubmitButton className="btn-ghost btn-sm">{v.active ? "Nonaktifkan" : "Aktifkan"}</SubmitButton>
                          </ActionForm>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card icon={<Gift />} title="Promo otomatis" description="Terpasang sendiri saat syarat terpenuhi. Hanya satu promo per transaksi.">
            {promos.length === 0 ? (
              <Empty title="Belum ada promo">Contoh: beli 2 gratis 1, atau hemat 5% untuk belanja di atas Rp1 juta.</Empty>
            ) : (
              <ul className="divide-y divide-border">
                {promos.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">{p.name} {live(p.active, p.startDate, p.endDate)}</p>
                      <p className="text-xs text-muted">
                        {p.kind === "bxgy" ? `Beli ${p.buyQty} ${skuName(p.buySku)}, gratis ${p.getQty} ${p.getSku === p.buySku ? "barang yang sama" : skuName(p.getSku)}` : `Belanja min. ${rupiah(p.minSpend)}: ${p.percent > 0 ? `hemat ${p.percent}%` : `potongan ${rupiah(p.amount)}`}`} · {period(p.startDate, p.endDate)}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <ActionForm action={togglePromoAction}><input type="hidden" name="id" value={p.id} /><SubmitButton className="btn-ghost btn-sm">{p.active ? "Nonaktifkan" : "Aktifkan"}</SubmitButton></ActionForm>
                      <ActionForm action={deletePromoAction} confirm={`Hapus promo "${p.name}"?`}><input type="hidden" name="id" value={p.id} /><SubmitButton className="btn-ghost btn-sm">Hapus</SubmitButton></ActionForm>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <details className="border-t border-border">
              <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-semibold text-primary md:px-5">Buat promo</summary>
              <ActionForm action={savePromoAction} inlineError className="grid gap-3 px-4 pb-4 sm:grid-cols-2 md:px-5">
                <div className="sm:col-span-2"><label htmlFor="pr-name" className="label">Nama promo</label><input id="pr-name" name="name" required className="input w-full" placeholder="Kaos kaki beli 2 gratis 1" /></div>
                <fieldset className="sm:col-span-2">
                  <legend className="label">Jenis</legend>
                  <div className="flex flex-wrap gap-4 text-sm">
                    <label className="flex min-h-11 items-center gap-2 md:min-h-9"><input type="radio" name="kind" value="bxgy" defaultChecked /> Beli X gratis Y</label>
                    <label className="flex min-h-11 items-center gap-2 md:min-h-9"><input type="radio" name="kind" value="threshold" /> Potongan di atas Rp N</label>
                  </div>
                </fieldset>
                <div>
                  <label htmlFor="pr-buy" className="label">Beli SKU (X)</label>
                  <select id="pr-buy" name="buySku" className="input w-full">{db.products.map((p) => <option key={p.sku} value={p.sku}>{p.sku} · {p.name}</option>)}</select>
                </div>
                <div>
                  <label htmlFor="pr-get" className="label">Gratis SKU (Y)</label>
                  <select id="pr-get" name="getSku" className="input w-full" defaultValue=""><option value="">Sama dengan X</option>{db.products.map((p) => <option key={p.sku} value={p.sku}>{p.sku} · {p.name}</option>)}</select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label htmlFor="pr-bq" className="label">Jumlah beli</label><input id="pr-bq" name="buyQty" inputMode="numeric" defaultValue={2} className="input w-full" /></div>
                  <div><label htmlFor="pr-gq" className="label">Jumlah gratis</label><input id="pr-gq" name="getQty" inputMode="numeric" defaultValue={1} className="input w-full" /></div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div><label htmlFor="pr-min" className="label">Min. belanja</label><input id="pr-min" name="minSpend" inputMode="numeric" defaultValue={0} className="input w-full" /></div>
                  <div><label htmlFor="pr-pct" className="label">Persen</label><input id="pr-pct" name="percent" inputMode="decimal" defaultValue={0} className="input w-full" /></div>
                  <div><label htmlFor="pr-amt" className="label">atau Rp</label><input id="pr-amt" name="amount" inputMode="numeric" defaultValue={0} className="input w-full" /></div>
                </div>
                <div><label htmlFor="pr-s" className="label">Mulai</label><input id="pr-s" name="startDate" type="date" className="input w-full" /></div>
                <div><label htmlFor="pr-e" className="label">Sampai</label><input id="pr-e" name="endDate" type="date" className="input w-full" /></div>
                <p className="hint sm:col-span-2">Beli X gratis Y memakai kolom SKU dan jumlah; potongan di atas Rp N memakai min. belanja dan persen atau rupiah.</p>
                <SubmitButton className="btn sm:col-span-2">Simpan promo</SubmitButton>
              </ActionForm>
            </details>
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card icon={<Star />} title="Program poin">
            <ActionForm action={saveLoyaltyAction} inlineError className="space-y-3 p-4 md:p-5">
              <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" name="enabled" value="1" defaultChecked={loyalty.enabled} className="size-4 accent-primary" /> Aktifkan poin untuk pelanggan terdaftar</label>
              <div className="grid grid-cols-2 gap-3">
                <div><label htmlFor="ly-rp" className="label">Belanja per 1 poin (Rp)</label><input id="ly-rp" name="rpPerPoint" inputMode="numeric" defaultValue={loyalty.rpPerPoint} className="input w-full" /></div>
                <div><label htmlFor="ly-val" className="label">Nilai 1 poin (Rp)</label><input id="ly-val" name="pointValue" inputMode="numeric" defaultValue={loyalty.pointValue} className="input w-full" /></div>
              </div>
              <div><label htmlFor="ly-max" className="label">Tukar poin maks. (% belanja)</label><input id="ly-max" name="maxRedeemPercent" inputMode="numeric" defaultValue={loyalty.maxRedeemPercent} className="input w-full" /></div>
              <p className="hint">Poin dihitung dari belanja setelah potongan, tanpa PPN dan ongkir. Pesanan yang dibatalkan tidak memberi poin dan mengembalikan poin yang ditukar.</p>
              <SubmitButton className="btn w-full">Simpan pengaturan poin</SubmitButton>
            </ActionForm>
          </Card>

          <Card icon={<TicketPercent />} title="Buat voucher">
            <ActionForm action={saveVoucherAction} inlineError className="grid grid-cols-2 gap-3 p-4 md:p-5">
              <div className="col-span-2"><label htmlFor="v-code" className="label">Kode</label><input id="v-code" name="code" required placeholder="HEMAT10" className="input w-full uppercase" autoComplete="off" /></div>
              <div>
                <label htmlFor="v-kind" className="label">Jenis</label>
                <select id="v-kind" name="kind" className="input w-full"><option value="percent">Persen</option><option value="amount">Rupiah</option></select>
              </div>
              <div><label htmlFor="v-val" className="label">Nilai</label><input id="v-val" name="value" required inputMode="decimal" placeholder="10" className="input w-full" /></div>
              <div><label htmlFor="v-maxd" className="label">Maks. potongan</label><input id="v-maxd" name="maxDiscount" inputMode="numeric" placeholder="0 = tanpa" className="input w-full" /></div>
              <div><label htmlFor="v-min" className="label">Min. belanja</label><input id="v-min" name="minSpend" inputMode="numeric" placeholder="0" className="input w-full" /></div>
              <div><label htmlFor="v-s" className="label">Mulai</label><input id="v-s" name="startDate" type="date" className="input w-full" /></div>
              <div><label htmlFor="v-e" className="label">Sampai</label><input id="v-e" name="endDate" type="date" className="input w-full" /></div>
              <div><label htmlFor="v-max" className="label">Kuota total</label><input id="v-max" name="maxUses" inputMode="numeric" placeholder="0 = tanpa" className="input w-full" /></div>
              <div><label htmlFor="v-pc" className="label">Per pelanggan</label><input id="v-pc" name="maxUsesPerCustomer" inputMode="numeric" placeholder="0 = tanpa" className="input w-full" /></div>
              <div className="col-span-2">
                <label htmlFor="v-cat" className="label">Hanya kategori <span className="font-normal text-muted">(opsional)</span></label>
                <select id="v-cat" name="categories" multiple size={Math.min(4, categories.length)} className="input h-auto w-full py-1">{categories.map((c) => <option key={c} value={c}>{c}</option>)}</select>
              </div>
              <div className="col-span-2"><label htmlFor="v-sku" className="label">Hanya SKU <span className="font-normal text-muted">(opsional, pisahkan koma)</span></label><input id="v-sku" name="skus" className="input w-full" /></div>
              <label className="col-span-2 flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="stackable" value="1" className="size-4 accent-primary" /> Boleh digabung dengan promo otomatis</label>
              <SubmitButton className="btn-primary col-span-2">Simpan voucher</SubmitButton>
            </ActionForm>
          </Card>
        </div>
      </div>
    </>
  );
}
