import { BadgeCheck, Download, Hourglass, RefreshCw, Scale, Search, Wallet } from "lucide-react";
import Link from "next/link";
import { pullPayoutsAction, recordPayoutAction, resolvePayoutAction } from "@/app/finance-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, ChannelBadge, Empty, PageHeader, Stat, StatRow } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { FEE_KEYS, FEE_LABEL, feeTotal, filterPayoutRows, missingPayoutCount, PAYOUT_STATUS_LABEL, payoutRows, payoutSummary } from "@/lib/finance/settlement";
import { dateOnly, number, rupiah } from "@/lib/format";
import type { PayoutStatus } from "@/lib/types";
import { PayoutStatusBadge } from "../ui";
import { ScrollTabs } from "@/components/scroll-tabs";

const PAGE_SIZE = 50;
const TABS: (PayoutStatus | "all")[] = ["all", "mismatch", "pending", "settled"];

export default async function PayoutsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { role } = await requireAccess("finance.view");
  const manage = can(role, "finance.manage");
  const sp = await searchParams;
  const db = await getDB();
  const status = (TABS as string[]).includes(sp.status ?? "") ? (sp.status as PayoutStatus | "all") : "all";
  const store = sp.store ?? "";
  const all = payoutRows(db);
  const base = filterPayoutRows(all, { store, q: sp.q });
  const rows = filterPayoutRows(base, { status });
  const sum = payoutSummary(base);
  const missing = missingPayoutCount(db);
  const page = Math.max(1, Math.min(Number(sp.page) || 1, Math.ceil(rows.length / PAGE_SIZE) || 1));
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const link = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ status, store, q: sp.q, ...patch })) if (v && v !== "all") p.set(k, v);
    return `/finance/payouts${p.size ? `?${p}` : ""}`;
  };
  const exportHref = `/finance/payouts/export?${new URLSearchParams(Object.entries({ status, store, q: sp.q ?? "" }).filter(([, v]) => v && v !== "all"))}`;
  const count = (s: PayoutStatus | "all") => (s === "all" ? base.length : base.filter((p) => p.status === s).length);

  return (
    <>
      <PageHeader
        title="Pencairan"
        subtitle="Cocokkan dana yang dicairkan marketplace dengan perhitungan per pesanan"
        actions={
          <>
            <a className="btn" href={exportHref} download>
              <Download aria-hidden className="size-4" />
              Export CSV
            </a>
            {manage && (
              <ActionForm action={pullPayoutsAction}>
                <SubmitButton icon={<RefreshCw aria-hidden className="size-4" />}>Tarik data pencairan</SubmitButton>
              </ActionForm>
            )}
          </>
        }
      />

      {missing > 0 && (
        <p className="mb-4 rounded-md bg-warning-soft px-4 py-3 text-sm text-warning">
          {number(missing)} pesanan terkirim belum punya data pencairan.{manage ? " Tekan Tarik data pencairan untuk mengambilnya." : " Minta Owner atau Admin menarik data pencairan."}
        </p>
      )}

      <StatRow>
        <Stat icon={<Wallet />} label="Dana diharapkan" value={rupiah(sum.expected)} hint={`${number(sum.count)} pesanan, potongan ${rupiah(sum.fees)}`} />
        <Stat icon={<BadgeCheck />} label="Sudah cair" value={rupiah(sum.received)} tone="good" />
        <Stat icon={<Hourglass />} label="Menunggu cair" value={rupiah(sum.pending)} />
        <Stat icon={<Scale />} label="Selisih belum dicek" value={rupiah(sum.mismatchAmount)} hint={`${number(sum.mismatchCount)} pesanan`} tone={sum.mismatchCount ? "danger" : "default"} href={sum.mismatchCount ? link({ status: "mismatch", page: undefined }) : undefined} />
      </StatRow>

      <Card className="mt-4">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border p-3 md:px-5">
          <form action="/finance/payouts" className="flex flex-wrap items-end gap-2" aria-label="Filter pencairan">
            {status !== "all" && <input type="hidden" name="status" value={status} />}
            <div>
              <label htmlFor="po-q" className="label">No. pesanan atau catatan</label>
              <input id="po-q" name="q" defaultValue={sp.q} className="input w-56" placeholder="Cari…" />
            </div>
            <div>
              <label htmlFor="po-store" className="label">Toko</label>
              <select id="po-store" name="store" defaultValue={store} className="input">
                <option value="">Semua toko</option>
                {db.stores.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <button className="btn-soft">
              <Search aria-hidden className="size-4" />
              Terapkan
            </button>
            {(store || sp.q) && <Link href={link({ store: undefined, q: undefined, page: undefined })} className="btn-ghost">Reset filter</Link>}
          </form>
          <ScrollTabs label="Status pencairan" activeKey={status} className="-mx-3 max-w-[calc(100%+1.5rem)] px-3 py-0.5">
            <ul className="seg">
              {TABS.map((t) => (
                <li key={t}>
                  <Link href={link({ status: t, page: undefined })} aria-current={status === t ? "page" : undefined} className="seg-item">
                    {t === "all" ? "Semua" : PAYOUT_STATUS_LABEL[t]}
                    <span className="seg-count">{number(count(t))}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </ScrollTabs>
        </div>

        {shown.length === 0 ? (
          <Empty icon={<Wallet aria-hidden />} title={all.length ? "Tidak ada pencairan yang cocok" : "Belum ada data pencairan"}>
            {all.length ? "Ubah filter atau status di atas." : "Data pencairan dibuat untuk pesanan marketplace yang sudah dikirim. Tekan Tarik data pencairan."}
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-hover">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Pesanan</th>
                  <th className="num">Omzet</th>
                  <th className="num">Potongan</th>
                  <th className="num">Diharapkan</th>
                  <th className="num">Diterima</th>
                  <th className="num">Selisih</th>
                  <th><span className="sr-only">Rincian dan tindakan</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <PayoutStatusBadge status={p.status} resolved={p.resolved} />
                      {p.note && <div className="mt-1 max-w-48 text-xs text-muted">{p.note}</div>}
                    </td>
                    <td className="whitespace-nowrap">
                      {p.channel && <ChannelBadge channel={p.channel} />}
                      <div className="code mt-1 font-medium">{p.externalOrderId}</div>
                      <div className="text-xs text-muted">{dateOnly(p.orderDate)}{p.settledAt ? ` · cair ${dateOnly(p.settledAt)}` : ""}</div>
                    </td>
                    <td className="num">{rupiah(p.gross)}</td>
                    <td className="num">−{rupiah(feeTotal(p.fees))}</td>
                    <td className="num font-medium">{rupiah(p.expected)}</td>
                    <td className="num">{p.actual === null ? <span className="text-muted">Belum cair</span> : rupiah(p.actual)}</td>
                    <td className={`num font-semibold ${p.diff ? "text-danger" : ""}`}>{p.diff === null ? "" : p.diff === 0 ? "0" : `−${rupiah(p.diff)}`}</td>
                    <td className="w-0">
                      <button type="button" popoverTarget={`po-${p.id}`} className="btn btn-sm" aria-label={`Rincian pencairan ${p.externalOrderId}`}>
                        Rincian
                      </button>
                      <div id={`po-${p.id}`} popover="auto" className="m-auto w-[min(22rem,calc(100vw-2rem))] space-y-3 rounded-xl border border-border bg-surface p-4 text-left text-fg shadow-lg backdrop:bg-overlay">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-[15px] font-semibold">Rincian pencairan</p>
                            <p className="code text-muted">{p.externalOrderId}</p>
                          </div>
                          <button type="button" popoverTarget={`po-${p.id}`} popoverTargetAction="hide" className="btn-ghost btn-sm">Tutup</button>
                        </div>
                          <dl className="space-y-1 text-sm">
                            <div className="flex justify-between gap-3"><dt className="text-muted">Omzet produk</dt><dd className="tabular-nums">{rupiah(p.gross)}</dd></div>
                            {FEE_KEYS.map((k) => (
                              <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{FEE_LABEL[k]}</dt><dd className="tabular-nums">{p.fees[k] ? `−${rupiah(p.fees[k])}` : "0"}</dd></div>
                            ))}
                            <div className="flex justify-between gap-3 border-t border-border pt-1 font-semibold"><dt>Diharapkan</dt><dd className="tabular-nums">{rupiah(p.expected)}</dd></div>
                          </dl>
                          {manage && p.status !== "settled" && (
                            <ActionForm action={recordPayoutAction} inlineError className="space-y-2 border-t border-border pt-3">
                              <input type="hidden" name="id" value={p.id} />
                              <div>
                                <label htmlFor={`act-${p.id}`} className="label">Nominal yang masuk ke saldo</label>
                                <input id={`act-${p.id}`} name="actual" inputMode="numeric" required defaultValue={p.actual ?? p.expected} className="input w-full" />
                              </div>
                              <SubmitButton className="btn btn-sm w-full">Catat pencairan</SubmitButton>
                            </ActionForm>
                          )}
                          {manage && p.status === "mismatch" && (
                            <ActionForm action={resolvePayoutAction} inlineError className="space-y-2 border-t border-border pt-3">
                              <input type="hidden" name="id" value={p.id} />
                              <div>
                                <label htmlFor={`note-${p.id}`} className="label">Penyebab selisih</label>
                                <input id={`note-${p.id}`} name="note" required maxLength={200} className="input w-full" placeholder="Contoh: klaim ongkir ditolak" />
                              </div>
                              <SubmitButton className="btn-primary btn-sm w-full">Tandai selesai</SubmitButton>
                            </ActionForm>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > PAGE_SIZE && (
          <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm text-muted md:px-5">
            <span>{number((page - 1) * PAGE_SIZE + 1)}–{number(Math.min(page * PAGE_SIZE, rows.length))} dari {number(rows.length)}</span>
            <span className="flex gap-2">
              {page > 1 && <Link className="btn btn-sm" href={link({ page: String(page - 1) })}>Sebelumnya</Link>}
              {page * PAGE_SIZE < rows.length && <Link className="btn btn-sm" href={link({ page: String(page + 1) })}>Berikutnya</Link>}
            </span>
          </div>
        )}
      </Card>
      <p className="mt-3 text-xs text-muted">Mode demo: rincian potongan dihitung dari tarif contoh per channel. Di mode live, rincian diambil dari data pencairan (escrow) tiap marketplace.</p>
    </>
  );
}
