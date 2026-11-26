import { History, Lightbulb, RefreshCw } from "lucide-react";
import Link from "next/link";
import { insightAction } from "@/app/ai-actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AiPending } from "@/components/ai/ai-client";
import { AiDisabledNotice, AiLabel, AiMeta, QuotaNote } from "@/components/ai/ai-ui";
import { InsightLists } from "@/components/ai/insight-view";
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
        title="Insight AI"
        subtitle="Ringkasan tren, toko dan SKU terbaik, anomali dan rekomendasi. AI hanya menerima angka agregat (total, per channel, per toko, SKU teratas), bukan data pesanan atau pembeli."
        actions={
          <ul className="seg" aria-label="Periode">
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
      <AiDisabledNotice status={status} />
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
            <Empty title="Belum ada insight untuk periode ini hari ini">Tekan Buat insight. Hasilnya disimpan sampai besok.</Empty>
          )}
          <ActionForm action={insightAction} className="space-y-2" inlineError>
            <input type="hidden" name="period" value={period} />
            {run && <input type="hidden" name="refresh" value="1" />}
            <div className="flex flex-wrap items-center gap-3">
              {status.enabled && canView ? (
                <SubmitButton className={run ? "btn" : "btn-primary"} icon={<RefreshCw aria-hidden className="size-4" />}>{run ? "Perbarui insight" : "Buat insight"}</SubmitButton>
              ) : (
                <button type="button" className="btn" disabled><RefreshCw aria-hidden className="size-4" /> Buat insight</button>
              )}
              <QuotaNote {...quota} />
            </div>
            <AiPending />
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
