import { Plus, ReceiptText, Trash2 } from "lucide-react";
import Link from "next/link";
import { addExpenseAction, deleteExpenseAction } from "@/app/finance-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Empty, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABEL, monthlyExpenseTotals } from "@/lib/finance/expenses";
import { dateOnly, dayKey, number, rupiah } from "@/lib/format";
import { FinanceTabs, monthLabel } from "../ui";

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { role } = await requireAccess("finance.view");
  const manage = can(role, "finance.manage");
  const db = await getDB();
  const expenses = db.expenses ?? [];
  const months = monthlyExpenseTotals(expenses);
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : (months[0]?.month ?? dayKey(new Date()).slice(0, 7));
  const list = expenses.filter((e) => e.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const monthTotal = list.reduce((a, e) => a + e.amount, 0);
  const storeName = (id: string | null) => (id ? (db.stores.find((s) => s.id === id)?.name ?? "(toko dihapus)") : "Umum");

  return (
    <>
      <PageHeader title="Keuangan" subtitle="Catat biaya operasional agar laba rugi mencerminkan biaya sebenarnya" />
      <FinanceTabs current="/finance/expenses" />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div className="space-y-4">
          {manage && (
            <Card title="Catat pengeluaran">
              <ActionForm action={addExpenseAction} className="grid gap-3 p-4 md:p-5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ex-date" className="label">Tanggal</label>
                    <input id="ex-date" type="date" name="date" required defaultValue={dayKey(new Date())} className="input w-full" />
                  </div>
                  <div>
                    <label htmlFor="ex-amount" className="label">Nominal (Rp)</label>
                    <input id="ex-amount" name="amount" inputMode="numeric" required placeholder="150000" className="input w-full" />
                  </div>
                </div>
                <div>
                  <label htmlFor="ex-cat" className="label">Kategori</label>
                  <select id="ex-cat" name="category" className="input w-full" defaultValue="lainnya">
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{EXPENSE_CATEGORY_LABEL[c]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ex-store" className="label">Toko (opsional)</label>
                  <select id="ex-store" name="storeId" className="input w-full" defaultValue="">
                    <option value="">Umum, tidak terkait toko</option>
                    {db.stores.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                  <p className="hint">Biaya iklan per toko dihitung ke laba rugi toko itu.</p>
                </div>
                <div>
                  <label htmlFor="ex-note" className="label">Catatan</label>
                  <input id="ex-note" name="note" maxLength={200} className="input w-full" placeholder="Contoh: kardus 500 pcs" />
                </div>
                <SubmitButton icon={<Plus aria-hidden className="size-4" />}>Simpan pengeluaran</SubmitButton>
              </ActionForm>
            </Card>
          )}

          <Card title="Total per bulan">
            {months.length === 0 ? (
              <p className="p-5 text-sm text-muted">Belum ada pengeluaran tercatat.</p>
            ) : (
              <ul className="divide-y divide-border">
                {months.map((m) => (
                  <li key={m.month}>
                    <Link href={`/finance/expenses?month=${m.month}`} aria-current={m.month === month ? "page" : undefined} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-surface-2 aria-[current=page]:bg-primary-soft aria-[current=page]:font-semibold aria-[current=page]:text-primary md:px-5">
                      <span>{monthLabel(m.month)}</span>
                      <span className="tabular-nums">{rupiah(m.total)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card title={`Pengeluaran ${monthLabel(month)}`} description={`${number(list.length)} catatan, total ${rupiah(monthTotal)}`}>
          {list.length === 0 ? (
            <Empty icon={<ReceiptText aria-hidden />} title="Tidak ada pengeluaran di bulan ini">
              {manage ? "Catat sewa, gaji, iklan atau packaging lewat formulir di samping." : "Owner atau Admin mencatat pengeluaran di sini."}
            </Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-hover">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Kategori</th>
                    <th>Catatan</th>
                    <th>Toko</th>
                    <th className="num">Nominal</th>
                    {manage && <th><span className="sr-only">Hapus</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {list.map((e) => (
                    <tr key={e.id}>
                      <td className="whitespace-nowrap">{dateOnly(`${e.date}T12:00:00+07:00`)}</td>
                      <td className="whitespace-nowrap">{EXPENSE_CATEGORY_LABEL[e.category]}</td>
                      <td className="min-w-48">
                        {e.note || <span className="text-muted">Tanpa catatan</span>}
                        <div className="text-xs text-muted">oleh {e.createdBy}</div>
                      </td>
                      <td className="text-xs whitespace-nowrap">{storeName(e.storeId)}</td>
                      <td className="num font-medium">{rupiah(e.amount)}</td>
                      {manage && (
                        <td className="w-0">
                          <ActionForm action={deleteExpenseAction} confirm={`Hapus pengeluaran ${rupiah(e.amount)}?`}>
                            <input type="hidden" name="id" value={e.id} />
                            <SubmitButton className="btn-ghost btn-icon btn-sm" aria-label={`Hapus pengeluaran ${e.note || EXPENSE_CATEGORY_LABEL[e.category]}`} icon={<Trash2 aria-hidden className="size-4" />}>
                              {null}
                            </SubmitButton>
                          </ActionForm>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
