import { ClipboardPlus, LineChart, TrendingUp } from "lucide-react";
import Link from "next/link";
import { forecastAction } from "@/app/ai-actions";
import { poFromSuggestionsAction } from "@/app/inventory-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AiPending, LiveStepper, StepSignal } from "@/components/ai/ai-client";
import { AiDisabledNotice, AiLabel, AiMeta, QuotaNote } from "@/components/ai/ai-ui";
import { AiApprovalNote, AiToolChip } from "@/components/ai/tools";
import { HowItWorks } from "@/components/how-it-works";
import type { Step } from "@/components/stepper";
import { Card, Empty, PageHeader, ProductCell, Stat, StatRow } from "@/components/ui";
import { aiStatus } from "@/lib/ai/config";
import { FORECAST_DEFAULTS, forecastRows } from "@/lib/ai/forecast";
import { aiQuotaUsed } from "@/lib/ai/run";
import { readAi } from "@/lib/ai/store";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { number, rupiah } from "@/lib/format";
import { list } from "@/lib/inventory/store";

const perDay = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
const TREND = { naik: "text-success", turun: "text-danger", stabil: "text-muted" } as const;
const CONF = { TINGGI: "Tinggi", SEDANG: "Sedang", RENDAH: "Rendah" } as const;

const STEPS: Step[] = [
  { label: "Lihat yang segera habis", hint: "Tabel di bawah sudah dihitung sistem dari penjualan 7 dan 30 hari. Tanpa AI pun angkanya berlaku." },
  { label: "Catatan AI (opsional)", hint: "AI membaca tren dan boleh menyesuaikan jumlah pesan, paling banyak ±50% dari hitungan sistem." },
  { label: "Buat PO dari saran", hint: "Centang SKU, cek pemasok dan jumlahnya, lalu buat PO draft. Belum ada yang dipesan ke pemasok." },
];

export default async function AiForecastPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const db = await getDB();
  const { role, tenantId } = await requireAccess("ai.use");
  const { all } = await searchParams;
  const status = aiStatus();
  const quota = await aiQuotaUsed(tenantId);
  const canPo = can(role, "inventory.adjust");
  const run = readAi(db).forecast;
  const notes = new Map((run?.items ?? []).map((n) => [n.sku, n]));
  const rows = forecastRows(db);
  const todo = rows.filter((r) => r.reorderQty > 0 || (notes.get(r.sku)?.adjustedQty ?? 0) > 0);
  const shown = all === "1" ? rows.filter((r) => r.sold30 > 0 || r.available > 0) : todo;
  const suppliers = list(db, "suppliers");
  const qtyOf = (sku: string, base: number) => notes.get(sku)?.adjustedQty ?? base;
  const soonest = todo.reduce<number | null>((m, r) => (r.daysUntilStockout === null ? m : m === null ? r.daysUntilStockout : Math.min(m, r.daysUntilStockout)), null);
  const value = todo.reduce((a, r) => a + qtyOf(r.sku, r.reorderQty) * r.unitCost, 0);

  return (
    <>
      <PageHeader leading={<AiToolChip id="forecast" />} title="Ramalan stok" subtitle="SKU yang segera habis dan jumlah yang perlu dipesan. Angkanya dihitung sistem; AI menambahkan catatan." />
      <AiDisabledNotice status={status} role={role} />

      <section id="langkah" aria-label="Alur Ramalan stok" className="card mb-5 scroll-mt-24 space-y-4 p-4 md:mb-6 md:p-5">
        <LiveStepper key={`${run?.id ?? "none"}`} steps={STEPS} current={run ? 2 : 0} label="Langkah Ramalan stok" />
        <AiApprovalNote />
        <HowItWorks
          items={[
            <><b>Laju per hari</b> = rata-rata penjualan 7 hari dan 30 hari terakhir.</>,
            <><b>Habis dalam ±5 hari</b> = stok tersedia dibagi laju per hari. Kuning bila lebih cepat dari lead time pemasok.</>,
            <>Jumlah pesan cukup untuk lead time + {FORECAST_DEFAULTS.safetyDays} hari pengaman + {FORECAST_DEFAULTS.coverDays} hari stok, dikurangi stok tersedia dan barang dalam perjalanan, dibulatkan ke kelipatan 5.</>,
            "Buat PO dari saran membuat PO draft per pemasok. PO baru dikirim ke pemasok setelah Anda menekan Pesan di halaman PO.",
          ]}
        />
      </section>

      <StatRow>
        <Stat label="SKU perlu dipesan" value={number(todo.length)} tone={todo.length ? "warn" : "good"} />
        <Stat label="Habis paling cepat" value={soonest === null ? "-" : `±${number(soonest)} hari`} tone={soonest !== null && soonest <= 7 ? "warn" : "default"} />
        <Stat label="Perkiraan biaya" value={rupiah(value)} hint="Harga pemasok utama" />
        <Stat label="Stok untuk" value={`${FORECAST_DEFAULTS.coverDays} hari`} hint={`+ lead time + ${FORECAST_DEFAULTS.safetyDays} hari pengaman`} />
      </StatRow>

      <Card className="mt-4" icon={<LineChart />} title="Catatan AI (opsional)" description={run ? <AiMeta at={run.createdAt} by={run.createdBy} model={run.model} /> : "Ringkasan tren dan saran belanja dari AI. Tabel di bawah tetap berlaku tanpa ini."} actions={run ? <AiLabel /> : undefined}>
        <div className="space-y-3 p-4 md:p-5">
          {run ? (
            <>
              <p className="font-serif text-lg font-semibold">{run.headline}</p>
              {run.summary && <p className="text-[15px]">{run.summary}</p>}
              {run.actionSteps.length > 0 && (
                <ol className="list-decimal space-y-1 pl-5 text-[15px]">
                  {run.actionSteps.map((s, i) => <li key={i}>{s}</li>)}
                </ol>
              )}
            </>
          ) : (
            <p className="text-sm text-muted">Belum ada catatan. AI akan menjelaskan tren tiap SKU dan boleh menggeser jumlah pesan, paling banyak ±50%.</p>
          )}
          <ActionForm action={forecastAction} className="space-y-2" inlineError>
            <StepSignal step={1} busy="AI sedang membaca tren penjualan. Biasanya 10–40 detik." />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {status.enabled && canPo ? (
                <SubmitButton className="btn max-sm:w-full" icon={<TrendingUp aria-hidden className="size-4" />}>{run ? "Perbarui catatan AI" : "Minta catatan AI"}</SubmitButton>
              ) : (
                <button type="button" className="btn max-sm:w-full" disabled><TrendingUp aria-hidden className="size-4" /> Minta catatan AI</button>
              )}
              <span className="text-xs text-muted">Biasanya 10–40 detik.</span>
            </div>
            <QuotaNote {...quota} />
            <AiPending text="AI sedang membaca tren. Biasanya 10–40 detik; biarkan halaman ini terbuka." looking={["Terjual 7 dan 30 hari serta deret 14 hari per SKU", "Stok tersedia, barang dalam perjalanan dan lead time pemasok"]} />
          </ActionForm>
        </div>
      </Card>

      <Card
        className="mt-4"
        icon={<TrendingUp />}
        title="Saran pesan per SKU"
        description="Centang SKU yang ingin dipesan, cek pemasok dan jumlahnya, lalu buat PO draft."
        actions={<Link href={all === "1" ? "/ai/forecast" : "/ai/forecast?all=1"} className="btn-ghost btn-sm">{all === "1" ? "Hanya yang perlu dipesan" : "Tampilkan semua SKU"}</Link>}
      >
        {shown.length === 0 ? (
          <Empty title="Belum ada yang perlu dipesan">Stok tersedia dan barang dalam perjalanan cukup untuk lead time setiap pemasok.</Empty>
        ) : (
          <ActionForm action={poFromSuggestionsAction}>
            <div className="overflow-x-auto">
              <table className="table table-hover">
                <thead>
                  <tr>
                    <th className="w-10"><span className="sr-only">Pilih</span></th>
                    <th>Produk</th>
                    <th className="num">Terjual 7 / 30 hr</th>
                    <th className="num">Laju per hari</th>
                    <th className="num">Tersedia</th>
                    <th className="num">Habis dalam</th>
                    <th className="num">Saran sistem</th>
                    <th>Catatan AI</th>
                    <th>Pemasok</th>
                    <th className="num">Pesan</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => {
                    const n = notes.get(r.sku);
                    const qty = qtyOf(r.sku, r.reorderQty);
                    return (
                      <tr key={r.sku}>
                        <td>
                          <label className="grid min-h-11 place-items-center md:min-h-0">
                            <span className="sr-only">Pilih {r.sku}</span>
                            <input type="checkbox" name="pick" value={r.sku} defaultChecked={qty > 0} disabled={!canPo} className="size-4 accent-primary" />
                          </label>
                        </td>
                        <td className="min-w-52"><ProductCell name={r.name} sku={r.sku} href={`/products/${encodeURIComponent(r.sku)}`} thumb={false} /></td>
                        <td className="num whitespace-nowrap">{number(r.sold7)} / {number(r.sold30)}</td>
                        <td className="num whitespace-nowrap">
                          {perDay.format(r.rate)}
                          <div className={`text-xs ${TREND[r.trend]}`}>Tren {r.trend}</div>
                        </td>
                        <td className={`num ${r.available === 0 ? "font-semibold text-danger" : ""}`}>{number(r.available)}{r.incoming > 0 && <div className="text-xs text-muted">+{number(r.incoming)} datang</div>}</td>
                        <td className={`num whitespace-nowrap ${r.daysUntilStockout !== null && r.daysUntilStockout <= r.leadTimeDays ? "font-semibold text-warning" : ""}`}>{r.daysUntilStockout === null ? "-" : `±${number(r.daysUntilStockout)} hari`}</td>
                        <td className="num">{number(r.reorderQty)}</td>
                        <td className="min-w-48 text-sm">
                          {n ? (
                            <>
                              {n.adjustedQty !== n.baseQty && <span className="font-semibold">AI: {number(n.adjustedQty)} unit. </span>}
                              {n.note}
                              <div className="text-xs text-muted">AI yakin: {CONF[n.confidence].toLowerCase()}</div>
                            </>
                          ) : (
                            <span className="text-muted">-</span>
                          )}
                        </td>
                        <td className="min-w-44">
                          <label className="sr-only" htmlFor={`sup-${r.sku}`}>Pemasok {r.sku}</label>
                          <select id={`sup-${r.sku}`} name={`sup:${r.sku}`} defaultValue={r.supplierId ?? ""} disabled={!canPo} className="input w-full">
                            <option value="">Pilih pemasok</option>
                            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                          </select>
                        </td>
                        <td className="num">
                          <label className="sr-only" htmlFor={`qty-${r.sku}`}>Jumlah pesan {r.sku}</label>
                          <input id={`qty-${r.sku}`} name={`qty:${r.sku}`} type="number" inputMode="numeric" min={0} defaultValue={qty} disabled={!canPo} className="input w-24 text-right tabular-nums" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {canPo && (
              <div className="flex flex-wrap items-end justify-end gap-3 border-t border-border p-4 md:p-5">
                <div>
                  <label htmlFor="fc-wh" className="label">Gudang tujuan</label>
                  <select id="fc-wh" name="warehouseId" defaultValue={db.settings.defaultWarehouseId} className="input w-full">{db.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
                </div>
                <SubmitButton className="btn-primary max-sm:w-full" icon={<ClipboardPlus aria-hidden className="size-4" />}>Buat PO dari saran</SubmitButton>
              </div>
            )}
            <p className="px-4 pb-4 text-xs text-muted md:px-5">Satu PO draft per pemasok, harga dari daftar harga pemasok. Setelah dibuat, Anda langsung dibawa ke PO draft untuk dicek dan dipesan.</p>
          </ActionForm>
        )}
      </Card>
    </>
  );
}
