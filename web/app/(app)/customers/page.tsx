import { Contact, Download, UserPlus } from "lucide-react";
import Link from "next/link";
import { createCustomerAction } from "@/app/sales-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ScrollTabs } from "@/components/scroll-tabs";
import { Tag } from "@/components/sales/bits";
import { Card, Empty, PageHeader, Stat, StatRow } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { dateOnly, number } from "@/lib/format";
import { customerStats, displayPhone, SEGMENT_HINT, SEGMENT_LABEL, type Segment } from "@/lib/sales/customers";
import { salesList } from "@/lib/sales/store";

export const metadata = { title: "Pelanggan | Drack Omni" };

const SEGS: (Segment | "all")[] = ["all", "new", "repeat", "dormant", "none"];
const SEG_TONE: Record<Segment, string> = { new: "bg-info-soft text-info", repeat: "bg-success-soft text-success", dormant: "bg-warning-soft text-warning", none: "bg-surface-3 text-neutral-strong" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ seg?: string; q?: string }> }) {
  const { role } = await requireAccess("customers.view");
  const sp = await searchParams;
  const db = await getDB();
  const now = new Date();
  const groups = salesList(db, "groups");
  const all = salesList(db, "customers").map((c) => ({ c, s: customerStats(db, c, now) }));
  const seg = (SEGS as string[]).includes(sp.seg ?? "") ? (sp.seg as Segment | "all") : "all";
  const q = (sp.q ?? "").trim().toLowerCase();
  const qDigits = q.replace(/\D/g, "").replace(/^0/, "62");
  const rows = all
    .filter(({ c, s }) => (seg === "all" || s.segment === seg) && (!q || c.name.toLowerCase().includes(q) || c.tags.some((t) => t.toLowerCase().includes(q)) || (qDigits.length >= 4 && c.phone.includes(qDigits))))
    .sort((a, b) => (b.s.lastAt ?? "").localeCompare(a.s.lastAt ?? "") || a.c.name.localeCompare(b.c.name));
  const count = (s: Segment | "all") => (s === "all" ? all.length : all.filter((x) => x.s.segment === s).length);
  const manage = can(role, "customers.manage");
  const href = (s: Segment | "all") => `/customers${s === "all" ? "" : `?seg=${s}`}`;

  return (
    <>
      <PageHeader
        title="Pelanggan"
        subtitle="Pembeli dari pesanan manual, kasir dan penawaran, dicocokkan lewat nomor HP. Pembeli marketplace ditautkan manual dari halaman pelanggan."
        actions={
          <a href="/customers/export" className="btn" download>
            <Download aria-hidden className="size-4" /> Unduh CSV
          </a>
        }
      />
      <StatRow className="mb-4 md:mb-5">
        <Stat label="Semua pelanggan" value={number(count("all"))} />
        <Stat label={SEGMENT_LABEL.new} value={number(count("new"))} hint={SEGMENT_HINT.new} href={href("new")} />
        <Stat label={SEGMENT_LABEL.repeat} value={number(count("repeat"))} hint={SEGMENT_HINT.repeat} href={href("repeat")} />
        <Stat label={SEGMENT_LABEL.dormant} value={number(count("dormant"))} hint={SEGMENT_HINT.dormant} tone={count("dormant") ? "warn" : "default"} href={href("dormant")} />
      </StatRow>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="card min-w-0" aria-label="Daftar pelanggan">
          <div className="flex flex-wrap items-end gap-3 border-b border-border p-4 md:px-5">
            <ScrollTabs label="Segmen" activeKey={seg} className="min-w-0 flex-1">
              <ul className="seg">
                {SEGS.map((s) => (
                  <li key={s}>
                    <Link href={href(s)} aria-current={seg === s ? "page" : undefined} className="seg-item">
                      {s === "all" ? "Semua" : SEGMENT_LABEL[s]}
                      <span className="seg-count">{number(count(s))}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </ScrollTabs>
            <form className="flex w-full gap-2 sm:w-auto" role="search">
              {seg !== "all" && <input type="hidden" name="seg" value={seg} />}
              <label htmlFor="cu-q" className="sr-only">Cari pelanggan</label>
              <input id="cu-q" name="q" defaultValue={sp.q ?? ""} placeholder="Nama, tag, atau nomor HP" className="input min-w-0 flex-1 sm:w-60" />
              <button className="btn-soft">Cari</button>
            </form>
          </div>
          {rows.length === 0 ? (
            <Empty icon={<Contact aria-hidden />} title={all.length ? "Tidak ada pelanggan yang cocok" : "Belum ada pelanggan"}>
              {all.length ? "Ubah segmen atau kata pencarian." : "Pelanggan tercatat otomatis saat pesanan manual atau transaksi kasir memakai nomor HP, atau tambahkan di formulir samping."}
            </Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-hover">
                <thead>
                  <tr><th>Pelanggan</th><th>Grup</th><th>Segmen</th><th className="num">Pesanan</th><th className="num">Belanja (Rp)</th><th>Terakhir</th><th className="num">Piutang (Rp)</th></tr>
                </thead>
                <tbody>
                  {rows.map(({ c, s }) => (
                    <tr key={c.id}>
                      <td className="min-w-48">
                        <Link href={`/customers/${c.id}`} className="font-medium text-primary hover:underline">{c.name}</Link>
                        <div className="text-xs text-muted">{c.phone ? displayPhone(c.phone) : "Tanpa nomor"}{c.tags.length ? ` · ${c.tags.join(", ")}` : ""}</div>
                      </td>
                      <td className="text-sm whitespace-nowrap">{groups.find((g) => g.id === c.groupId)?.name ?? "-"}</td>
                      <td><Tag tone={SEG_TONE[s.segment]}>{SEGMENT_LABEL[s.segment]}</Tag></td>
                      <td className="num">{number(s.orders)}</td>
                      <td className="num">{number(s.spend)}</td>
                      <td className="text-xs whitespace-nowrap text-muted">{s.lastAt ? dateOnly(s.lastAt) : "-"}</td>
                      <td className={`num ${s.receivable ? "font-semibold" : "text-muted"}`}>{number(s.receivable)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {manage && (
          <Card icon={<UserPlus />} title="Tambah pelanggan" description="Nomor HP dipakai untuk mencocokkan pesanan berikutnya.">
            <ActionForm action={createCustomerAction} inlineError className="space-y-3 p-4 md:p-5">
              <div><label htmlFor="nc-name" className="label">Nama</label><input id="nc-name" name="name" required maxLength={80} className="input w-full" /></div>
              <div><label htmlFor="nc-phone" className="label">No. HP / WhatsApp</label><input id="nc-phone" name="phone" type="tel" inputMode="tel" placeholder="0812-3456-7890" className="input w-full" /></div>
              <div><label htmlFor="nc-email" className="label">Email <span className="font-normal text-muted">(opsional)</span></label><input id="nc-email" name="email" type="email" className="input w-full" /></div>
              <div>
                <label htmlFor="nc-group" className="label">Grup</label>
                <select id="nc-group" name="groupId" className="input w-full" defaultValue="">
                  <option value="">Tanpa grup (harga normal)</option>
                  {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </div>
              <div><label htmlFor="nc-tags" className="label">Tag</label><input id="nc-tags" name="tags" placeholder="reseller, VIP" className="input w-full" /><p className="hint">Pisahkan dengan koma.</p></div>
              <input type="hidden" name="termsDays" value="" />
              <input type="hidden" name="npwp" value="" />
              <input type="hidden" name="note" value="" />
              <SubmitButton className="btn-primary w-full" icon={<UserPlus aria-hidden className="size-4" />}>Simpan pelanggan</SubmitButton>
            </ActionForm>
          </Card>
        )}
      </div>
    </>
  );
}
