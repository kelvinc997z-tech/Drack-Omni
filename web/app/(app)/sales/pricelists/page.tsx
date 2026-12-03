import { Tags, Users } from "lucide-react";
import { deleteGroupAction, deletePricelistAction, saveGroupAction, savePricelistAction } from "@/app/sales-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Empty, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { number } from "@/lib/format";
import { salesList } from "@/lib/sales/store";
import type { Pricelist, PricelistRule } from "@/lib/sales/types";
import type { Product } from "@/lib/types";

export const metadata = { title: "Daftar harga & grup | Drack Omni" };

const BLANK: PricelistRule = { sku: "", kind: "fixed", value: 0, minQty: 1 };

function RuleRows({ rules, products, idp }: { rules: PricelistRule[]; products: Product[]; idp: string }) {
  const rows = [...rules, BLANK, BLANK, BLANK];
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead><tr><th>SKU</th><th>Aturan</th><th className="num">Nilai</th><th className="num">Mulai qty</th><th className="num">Harga normal (Rp)</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td className="min-w-56">
                <label htmlFor={`${idp}-sku-${i}`} className="sr-only">SKU baris {i + 1}</label>
                <select id={`${idp}-sku-${i}`} name="ruleSku" defaultValue={r.sku} className="input w-full">
                  <option value="">{i < rules.length ? "Hapus baris ini" : "Pilih SKU…"}</option>
                  {products.map((p) => <option key={p.sku} value={p.sku}>{p.sku} · {p.name}</option>)}
                </select>
              </td>
              <td>
                <label htmlFor={`${idp}-kind-${i}`} className="sr-only">Jenis aturan baris {i + 1}</label>
                <select id={`${idp}-kind-${i}`} name="ruleKind" defaultValue={r.kind} className="input w-36"><option value="fixed">Harga tetap (Rp)</option><option value="percent">Diskon %</option></select>
              </td>
              <td className="num"><label htmlFor={`${idp}-val-${i}`} className="sr-only">Nilai baris {i + 1}</label><input id={`${idp}-val-${i}`} name="ruleValue" inputMode="decimal" defaultValue={r.sku ? r.value : ""} className="input w-28 text-right tabular-nums" /></td>
              <td className="num"><label htmlFor={`${idp}-min-${i}`} className="sr-only">Mulai qty baris {i + 1}</label><input id={`${idp}-min-${i}`} name="ruleMin" inputMode="numeric" defaultValue={r.minQty} className="input w-20 text-right tabular-nums" /></td>
              <td className="num text-muted">{r.sku ? number(products.find((p) => p.sku === r.sku)?.price ?? 0) : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PricelistForm({ pl, products }: { pl?: Pricelist; products: Product[] }) {
  const idp = pl?.id ?? "new";
  return (
    <ActionForm action={savePricelistAction} inlineError>
      {pl && <input type="hidden" name="id" value={pl.id} />}
      <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-[minmax(0,1fr)_12rem] md:px-5">
        <div><label htmlFor={`${idp}-name`} className="label">Nama</label><input id={`${idp}-name`} name="name" defaultValue={pl?.name ?? ""} required className="input w-full" placeholder="Harga reseller" /></div>
        <div><label htmlFor={`${idp}-def`} className="label">Diskon SKU lain (%)</label><input id={`${idp}-def`} name="defaultPercent" inputMode="decimal" defaultValue={pl?.defaultPercent ?? 0} className="input w-full" /></div>
      </div>
      <RuleRows rules={pl?.rules ?? []} products={products} idp={idp} />
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4 md:px-5">
        <p className="hint">Per SKU, aturan dengan qty minimum tertinggi yang terpenuhi dipakai. Tiga baris kosong untuk aturan baru.</p>
        <SubmitButton className="btn">{pl ? "Simpan daftar harga" : "Buat daftar harga"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export default async function PricelistsPage() {
  await requireAccess("sales.config");
  const db = await getDB();
  const groups = salesList(db, "groups");
  const pricelists = salesList(db, "pricelists");
  const customers = salesList(db, "customers");
  const products = [...db.products].sort((a, b) => a.sku.localeCompare(b.sku));

  return (
    <>
      <PageHeader title="Daftar harga & grup pelanggan" subtitle="Pelanggan di grup yang punya daftar harga otomatis mendapat harganya di kasir, pesanan manual dan penawaran. Hanya Owner/Admin yang bisa mengubah harga di luar daftar." />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-4">
          {pricelists.length === 0 && (
            <Card icon={<Tags />} title="Belum ada daftar harga"><Empty>Buat daftar harga di bawah, lalu pasang di grup pelanggan.</Empty></Card>
          )}
          {pricelists.map((pl) => (
            <Card
              key={pl.id}
              icon={<Tags />}
              title={pl.name}
              description={`Dipakai grup: ${groups.filter((g) => g.pricelistId === pl.id).map((g) => g.name).join(", ") || "belum ada"}`}
              actions={
                <ActionForm action={deletePricelistAction} confirm={`Hapus daftar harga "${pl.name}"?`}>
                  <input type="hidden" name="id" value={pl.id} />
                  <SubmitButton className="btn-ghost btn-sm">Hapus</SubmitButton>
                </ActionForm>
              }
            >
              <PricelistForm pl={pl} products={products} />
            </Card>
          ))}
          <Card icon={<Tags />} title="Daftar harga baru">
            <PricelistForm products={products} />
          </Card>
        </div>

        <Card icon={<Users />} title="Grup pelanggan" description="Grup menentukan daftar harga dan tempo faktur.">
          {groups.length === 0 ? (
            <Empty>Belum ada grup.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {groups.map((g) => (
                <li key={g.id} className="px-4 py-3 md:px-5">
                  <ActionForm action={saveGroupAction} inlineError className="grid grid-cols-2 gap-2">
                    <input type="hidden" name="id" value={g.id} />
                    <div className="col-span-2"><label htmlFor={`g-n-${g.id}`} className="label">Nama ({number(customers.filter((c) => c.groupId === g.id).length)} pelanggan)</label><input id={`g-n-${g.id}`} name="name" defaultValue={g.name} className="input w-full" /></div>
                    <div>
                      <label htmlFor={`g-p-${g.id}`} className="label">Daftar harga</label>
                      <select id={`g-p-${g.id}`} name="pricelistId" defaultValue={g.pricelistId ?? ""} className="input w-full"><option value="">Harga normal</option>{pricelists.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                    </div>
                    <div><label htmlFor={`g-t-${g.id}`} className="label">Tempo (hari)</label><input id={`g-t-${g.id}`} name="termsDays" inputMode="numeric" defaultValue={g.termsDays} className="input w-full" /></div>
                    <SubmitButton className="btn btn-sm">Simpan</SubmitButton>
                  </ActionForm>
                  <ActionForm action={deleteGroupAction} confirm={`Hapus grup ${g.name}?`} className="mt-2">
                    <input type="hidden" name="id" value={g.id} />
                    <SubmitButton className="btn-ghost btn-sm">Hapus grup</SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
          )}
          <ActionForm action={saveGroupAction} inlineError className="grid grid-cols-2 gap-2 border-t border-border p-4 md:px-5">
            <p className="col-span-2 text-sm font-semibold">Grup baru</p>
            <div className="col-span-2"><label htmlFor="g-new-n" className="label">Nama</label><input id="g-new-n" name="name" placeholder="Member" className="input w-full" /></div>
            <div>
              <label htmlFor="g-new-p" className="label">Daftar harga</label>
              <select id="g-new-p" name="pricelistId" className="input w-full"><option value="">Harga normal</option>{pricelists.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </div>
            <div><label htmlFor="g-new-t" className="label">Tempo (hari)</label><input id="g-new-t" name="termsDays" inputMode="numeric" defaultValue={0} className="input w-full" /></div>
            <SubmitButton className="btn col-span-2">Tambah grup</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
