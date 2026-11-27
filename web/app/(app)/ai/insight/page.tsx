import { History, Lightbulb, RefreshCw } from "lucide-react";
import Link from "next/link";
import { insightAction } from "@/app/ai-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AiPending, LiveStepper, StepSignal } from "@/components/ai/ai-client";
import { AiDisabledNotice, AiLabel, AiMeta, QuotaNote } from "@/components/ai/ai-ui";
import { InsightLists } from "@/components/ai/insight-view";
import { AiToolChip } from "@/components/ai/tools";
import { HowItWorks } from "@/components/how-it-works";
import type { Step } from "@/components/stepper";
import { Card, Empty, PageHeader, Stat, StatRow } from "@/components/ui";
import { aiStatus } from "@/lib/ai/config";
import { INSIGHT_PERIODS, insightAggregates, isInsightPeriod, type InsightPeriod } from "@/lib/ai/insights";
import { aiQuotaUsed } from "@/lib/ai/run";
import { cachedInsight } from "@/lib/ai/service";
import { readAi } from "@/lib/ai/store";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getDB } from "@/lib/data";
import { dateTime, number, rupiah } from "@/lib/format";

const STEPS: Step[] = [
  { label: "Pilih periode", hint: "Pilih 7, 30 atau 90 hari. Angka di bawah langsung mengikuti periode itu." },
  { label: "Buat insight", hint: "AI membaca angka ringkasan periode ini dan menuliskan tren, hal yang janggal dan saran." },
  { label: "Baca dan cocokkan", hint: "Bandingkan tulisan AI dengan angka hitungan sistem di atasnya sebelum mengambil keputusan." },
];

export default async function AiInsightPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const db = await getDB();
  const { role, tenantId } = await requireAccess("ai.use");
  const sp = await searchParams;
  const period: InsightPeriod = isInsightPeriod(sp.period) ? sp.period : "30";
  const status = aiStatus();
  const quota = await aiQuotaUsed(tenantId);
  const canView = can(role, "reports.view");
  const { figures: f, payload } = insightAggregates(db, period);
  const run = cachedInsight(db, period);
  const older = (readAi(db).insights ?? []).filter((i) => i.period === period && i.key !== run?.key).slice(0, 5);

  return (
    <>
      <PageHeader
        leading={<AiToolChip id="insight" />}
        title="Insight"
        subtitle="Ringkasan penjualan dari AI: tren, toko dan SKU terbaik, hal yang janggal, dan saran. AI hanya melihat angka ringkasan, bukan data pesanan atau pembeli."
        actions={
          <ul className="seg" aria-label="Periode insight">
            {(Object.keys(INSIGHT_PERIODS) as InsightPeriod[]).map((p) => (
              <li key={p}>
                <Link href={`/ai/insight?period=${p}`} aria-current={p === period ? "page" : undefined} className="seg-item">
                  {p} hari
                </Link>
              </li>
            ))}
          </ul>
        }
      />
      <AiDisabledNotice status={status} role={role} />

      <section id="langkah" aria-label="Alur Insight" className="card mb-5 scroll-mt-24 space-y-4 p-4 md:mb-6 md:p-5">
        <LiveStepper key={run?.key ?? `none-${period}`} steps={STEPS} current={run ? 2 : 1} label="Langkah Insight" />
        <HowItWorks
          items={[
            "AI menerima total, per channel, per toko, 8 SKU teratas dan deret harian periode ini, dibanding periode sebelumnya. Tidak ada baris pesanan atau data pembeli.",
            "Insight disimpan sekali per hari per periode, jadi membuka halaman ini lagi tidak memakai kuota. Tekan Perbarui bila ingin tulisan baru.",
            "Insight hanya bacaan: tidak ada data yang diubah.",
          ]}
        />
      </section>

      <StatRow>
        <Stat label="Pesanan" value={number(f.orders)} hint={`${number(f.prevOrders)} periode sebelumnya`} />
        <Stat label="Omzet" value={rupiah(f.revenue)} hint={`${rupiah(f.prevRevenue)} periode sebelumnya`} />
        <Stat label="Laba kotor" value={rupiah(f.profit)} tone={f.profit < 0 ? "danger" : "default"} />
        <Stat label="Dibatalkan" value={number(f.cancelled)} hint={`Rata-rata per pesanan ${rupiah(f.aov)}`} />
      </StatRow>
      <p className="mt-2 text-xs text-muted">Angka di atas dihitung sistem untuk {INSIGHT_PERIODS[period]}. Toko teratas: {payload.byStore.slice(0, 3).map((s) => `${s.store} (${rupiah(s.revenue)})`).join(", ") || "-"}.</p>

      <Card className="mt-4" icon={<Lightbulb />} title={run ? run.headline : "Insight hari ini"} description={run ? <AiMeta at={run.createdAt} by={run.createdBy} model={run.model} /> : `Dibuat sekali per hari per periode dan disimpan; perbarui bila perlu.`} actions={run ? <AiLabel>Dibuat oleh AI, cocokkan dengan angka di atas</AiLabel> : undefined}>
        <div className="space-y-4 p-4 md:p-5">
          {run ? (
            <>
              {run.summary && <p className="text-[15px]">{run.summary}</p>}
              <InsightLists run={run} />
            </>
          ) : (
            <Empty title={`Belum ada insight ${INSIGHT_PERIODS[period]} untuk hari ini`}>Tekan Buat insight. Hasilnya disimpan sampai besok, jadi bisa dibuka lagi tanpa memakai kuota.</Empty>
          )}
          <ActionForm action={insightAction} className="space-y-2" inlineError>
            <StepSignal step={1} busy="AI sedang membaca angka periode ini. Biasanya 10–40 detik." />
            <input type="hidden" name="period" value={period} />
            {run && <input type="hidden" name="refresh" value="1" />}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {status.enabled && canView ? (
                <SubmitButton className={`${run ? "btn" : "btn-primary"} max-sm:w-full`} icon={<RefreshCw aria-hidden className="size-4" />}>{run ? "Perbarui insight" : "Buat insight"}</SubmitButton>
              ) : (
                <button type="button" className="btn max-sm:w-full" disabled><RefreshCw aria-hidden className="size-4" /> Buat insight</button>
              )}
              <span className="text-xs text-muted">Biasanya 10–40 detik.</span>
            </div>
            <QuotaNote {...quota} />
            <AiPending text="AI sedang membaca angka. Biasanya 10–40 detik; biarkan halaman ini terbuka." looking={["Omzet, pesanan dan laba periode ini dan sebelumnya", "Angka per channel, per toko dan SKU teratas"]} />
          </ActionForm>
        </div>
      </Card>

      {older.length > 0 && (
        <Card className="mt-4" icon={<History />} title="Insight sebelumnya">
          <ul className="divide-y divide-border">
            {older.map((i) => (
              <li key={i.key} className="p-4 md:p-5">
                <p className="font-semibold">{i.headline}</p>
                <p className="text-xs text-muted">{dateTime(i.createdAt)} WIB · {i.createdBy}</p>
                {i.summary && <p className="mt-1 text-sm">{i.summary}</p>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
