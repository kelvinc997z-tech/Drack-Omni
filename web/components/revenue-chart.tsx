import { ORDER_CHANNEL_LABEL as CHANNEL_LABEL, type OrderChannel as Channel } from "@/lib/fulfilment/common";
import { rupiah } from "@/lib/format";

type Row = { day: string } & Record<Channel, number>;
const CHANNELS: Channel[] = ["shopee", "tiktok", "tokopedia", "manual"];

/**
 * Daily revenue, one blue bar per day (pure SVG, no client JS). The question it answers is
 * "how much did we sell each day", so it is a single series in the chart blue; the channel split
 * lives in the per-channel table beside it and in each bar's tooltip. A dashed line marks the
 * daily average, the last bar (today) is outlined because the day is not over.
 */
export function RevenueChart({ rows }: { rows: Row[] }) {
  const W = 760, H = 230, pad = { l: 52, r: 8, t: 22, b: 26 };
  const totals = rows.map((r) => CHANNELS.reduce((a, c) => a + r[c], 0));
  const grand = totals.reduce((a, b) => a + b, 0);
  if (grand === 0) {
    return <p className="py-12 text-sm text-muted">Belum ada omzet dalam 30 hari terakhir. Grafik terisi setelah ada pesanan dibayar.</p>;
  }
  const max = Math.max(1, ...totals);
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const niceMax = Math.ceil(max / step) * step;
  const bw = (W - pad.l - pad.r) / rows.length;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / niceMax);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * niceMax);
  const short = (v: number) => (v >= 1e6 ? `${(v / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt` : v >= 1e3 ? `${Math.round(v / 1e3)} rb` : String(v));
  const avg = grand / rows.length;
  const last = rows.length - 1;

  return (
    // Below ~600px the 11px axis labels would shrink unreadably, so the chart scrolls instead.
    <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full min-w-[600px] font-sans"
        role="img"
        aria-label={`Grafik batang omzet harian, ${rows.length} hari. Total ${rupiah(grand)}, rata-rata ${rupiah(Math.round(avg))} per hari. Tertinggi ${rupiah(max)}.`}
      >
        <text x={pad.l - 6} y={10} textAnchor="end" fontSize="11.5" fill="var(--color-muted)">Rp</text>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--color-rule)" : "var(--color-border)"} />
            {t > 0 && (
              <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="12" fill="var(--color-muted)">
                {short(t)}
              </text>
            )}
          </g>
        ))}
        {rows.map((r, i) => {
          const total = totals[i]!;
          const x = pad.l + i * bw + bw * 0.18;
          const w = bw * 0.64;
          return (
            <g key={r.day}>
              <title>{`${r.day.slice(8)}/${r.day.slice(5, 7)}${i === last ? " (hari ini, berjalan)" : ""}\nTotal: ${rupiah(total)}\n${CHANNELS.map((c) => `${CHANNEL_LABEL[c]}: ${rupiah(r[c])}`).join("\n")}`}</title>
              {/* Full-height hit area so the tooltip works on short bars too */}
              <rect x={pad.l + i * bw} width={bw} y={pad.t} height={H - pad.t - pad.b} fill="transparent" />
              {total > 0 &&
                (i === last ? (
                  <rect x={x + 0.75} width={w - 1.5} y={y(total) + 0.75} height={Math.max(0, y(0) - y(total) - 0.75)} fill="var(--color-primary-soft)" stroke="var(--color-chart-1)" strokeWidth="1.5" />
                ) : (
                  <rect x={x} width={w} y={y(total)} height={Math.max(0, y(0) - y(total))} fill="var(--color-chart-1)" />
                ))}
              {(i % 5 === 0 || i === last) && (
                <text x={x + w / 2} y={H - 8} textAnchor="middle" fontSize="12" fill="var(--color-muted)">
                  {r.day.slice(8)}/{r.day.slice(5, 7)}
                </text>
              )}
            </g>
          );
        })}
        <line x1={pad.l} x2={W - pad.r} y1={y(avg)} y2={y(avg)} stroke="var(--color-fg)" strokeDasharray="4 3" strokeWidth="1" />
      </svg>
      <p className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 bg-chart-1" /> Omzet per hari
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="w-4 border-t border-dashed border-fg" /> Rata-rata {rupiah(Math.round(avg))} per hari
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 border-[1.5px] border-chart-1 bg-primary-soft" /> Hari ini (berjalan)
        </span>
      </p>
    </div>
  );
}
