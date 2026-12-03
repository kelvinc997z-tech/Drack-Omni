import { Download, Landmark, Settings2 } from "lucide-react";
import { saveTaxAction } from "@/app/sales-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { FormAlert } from "@/components/action-form";
import { Card, Empty, PageHeader, Stat, StatRow } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { number, rupiah } from "@/lib/format";
import { formatNpwp } from "@/lib/inventory/supplier-profile";
import { taxOf } from "@/lib/sales/store";
import { taxReport, type TaxRow } from "@/lib/sales/tax";

export const metadata = { title: "PPN (rekap) | Drack Omni" };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function Rows({ rows, party }: { rows: TaxRow[]; party: string }) {
  if (!rows.length) return <Empty>Tidak ada dokumen pada periode ini.</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead><tr><th>Tanggal</th><th>Dokumen</th><th>{party}</th><th>NPWP/NIK</th><th className="num">DPP (Rp)</th><th className="num">PPN (Rp)</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td className="text-xs whitespace-nowrap">{r.date}</td>
              <td className="code text-xs">{r.doc}{r.ref && <span className="block text-muted">{r.ref}</span>}</td>
              <td className="min-w-36">{r.party}</td>
              <td className="code text-xs">{r.npwp || "-"}</td>
              <td className="num">{number(r.dpp)}</td>
              <td className="num">{number(r.ppn)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr><td colSpan={4}>Total</td><td className="num font-semibold">{number(rows.reduce((a, r) => a + r.dpp, 0))}</td><td className="num font-semibold">{number(rows.reduce((a, r) => a + r.ppn, 0))}</td></tr></tfoot>
      </table>
    </div>
  );
}

export default async function TaxPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const { role } = await requireAccess("tax.view");
  const sp = await searchParams;
  const db = await getDB();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const from = DATE.test(sp.from ?? "") ? sp.from! : `${today.slice(0, 7)}-01`;
  const to = DATE.test(sp.to ?? "") ? sp.to! : today;
  const s = taxOf(db);
  const r = taxReport(db, from, to);
  const edit = can(role, "sales.config");

  return (
    <>
      <PageHeader
        title="PPN (bantuan rekap)"
        subtitle="Rekap DPP dan PPN dari penjualan dan pembelian untuk diketik ulang di e-Faktur/Coretax. Bukan SPT dan tidak terhubung ke DJP; cek ulang dengan konsultan pajak Anda."
        actions={<a href={`/sales/tax/export?from=${from}&to=${to}`} className="btn" download><Download aria-hidden className="size-4" /> Unduh CSV</a>}
      />
      {!s.pkp && <FormAlert tone="warning" className="mb-4">Usaha belum ditandai PKP, jadi penjualan baru tidak memakai PPN. Ubah di pengaturan pajak bila sudah dikukuhkan sebagai PKP.</FormAlert>}

      <form className="card mb-4 flex flex-wrap items-end gap-3 p-4 md:p-5">
        <div><label htmlFor="t-from" className="label">Dari</label><input id="t-from" name="from" type="date" defaultValue={from} className="input w-44" /></div>
        <div><label htmlFor="t-to" className="label">Sampai</label><input id="t-to" name="to" type="date" defaultValue={to} className="input w-44" /></div>
        <button className="btn-soft">Terapkan</button>
      </form>

      <StatRow className="mb-4 md:mb-5">
        <Stat label="PPN keluaran" value={rupiah(r.keluaran.ppn)} hint={`DPP ${rupiah(r.keluaran.dpp)} · ${number(r.output.length)} dokumen`} />
        <Stat label="PPN masukan" value={rupiah(r.masukan.ppn)} hint={`DPP ${rupiah(r.masukan.dpp)} · ${number(r.input.length)} penerimaan PO`} />
        <Stat label={r.net >= 0 ? "Selisih (kurang bayar)" : "Selisih (lebih bayar)"} value={rupiah(Math.abs(r.net))} hint="Keluaran dikurangi masukan" tone={r.net > 0 ? "warn" : "default"} />
      </StatRow>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4">
          <Card icon={<Landmark />} title="PPN keluaran" description="Pesanan manual, kasir, penawaran dan servis yang memuat PPN, per tanggal pesanan (sama dengan laporan laba rugi).">
            <Rows rows={r.output} party="Pembeli" />
          </Card>
          <Card icon={<Landmark />} title="PPN masukan" description="Penerimaan barang dari PO yang harganya termasuk PPN. Tandai PPN di halaman PO.">
            <Rows rows={r.input} party="Pemasok" />
          </Card>
        </div>
        <Card icon={<Settings2 />} title="Pengaturan pajak">
          <ActionForm action={saveTaxAction} inlineError className="space-y-3 p-4 md:p-5">
            <fieldset disabled={!edit} className="space-y-3">
              <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" name="pkp" value="1" defaultChecked={s.pkp} className="size-4 accent-primary" /> Usaha sudah PKP</label>
              <div><label htmlFor="tx-npwp" className="label">NPWP usaha</label><input id="tx-npwp" name="npwp" inputMode="numeric" defaultValue={s.npwp ? formatNpwp(s.npwp) : ""} className="input w-full" /></div>
              <div><label htmlFor="tx-rate" className="label">Tarif PPN (%)</label><input id="tx-rate" name="rate" inputMode="decimal" defaultValue={s.rate} className="input w-full" /><p className="hint">Bawaan 11%. Aturan tarif efektif di Indonesia bisa berubah (misalnya DPP nilai lain); sesuaikan bila perlu.</p></div>
              <fieldset>
                <legend className="label">Harga jual</legend>
                <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-9"><input type="radio" name="inclusive" value="1" defaultChecked={s.inclusive} /> Sudah termasuk PPN</label>
                <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-9"><input type="radio" name="inclusive" value="0" defaultChecked={!s.inclusive} /> Belum termasuk, PPN ditambahkan</label>
              </fieldset>
            </fieldset>
            {edit && <SubmitButton className="btn w-full">Simpan pengaturan pajak</SubmitButton>}
            <p className="hint">Berlaku untuk penjualan baru. Dokumen lama tetap memakai PPN saat dibuat.</p>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
