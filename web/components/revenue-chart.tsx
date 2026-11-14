import { CHANNEL_LABEL, rupiah } from "@/lib/format";
import type { Channel } from "@/lib/types";

type Row = { day: string } & Record<Channel, number>;
const CHANNELS: Channel[] = ["shopee", "tiktok", "tokopedia"];
// Theme-aware channel colors from globals.css, so the chart follows light/dark mode.
const FILL: Record<Channel, string> = { shopee: "var(--color-ch-shopee)", tiktok: "var(--color-ch-tiktok)", tokopedia: "var(--color-ch-tokopedia)" };
const SWATCH: Record<Channel, string> = { shopee: "bg-ch-shopee", tiktok: "bg-ch-tiktok", tokopedia: "bg-ch-tokopedia" };

/** Stacked bar chart of daily revenue by channel (pure SVG, no client JS). */
export function RevenueChart({ rows }: { rows: Row[] }) {
  const W = 760, H = 240, pad = { l: 56, r: 8, t: 10, b: 28 };
  const max = Math.max(1, ...rows.map((r) => CHANNELS.reduce((a, c) => a + r[c], 0)));
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const niceMax = Math.ceil(max / step) * step;
  const bw = (W - pad.l - pad.r) / rows.length;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / niceMax);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * niceMax);
  const short = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(v % 1e6 ? 1 : 0)} jt` : v >= 1e3 ? `${Math.round(v / 1e3)} rb` : String(v));

  const grand = rows.reduce((a, r) => a + CHANNELS.reduce((b, c) => b + r[c], 0), 0);
  if (grand === 0) {
    return <p className="py-16 text-center text-sm text-muted">Belum ada omzet dalam periode ini. Grafik terisi setelah pesanan dibayar.</p>;
  }
  const totals = CHANNELS.map((c) => `${CHANNEL_LABEL[c]} ${rupiah(rows.reduce((a, r) => a + r[c], 0))}`).join(", ");

  return (
    <div>
      {/* Below ~600px the 11px axis labels would shrink unreadably, so the chart scrolls instead. */}
      <div className="-mx-4 overflow-x-auto px-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[600px]" role="img" aria-label={`Grafik omzet harian per channel, ${rows.length} hari. Total ${rupiah(grand)}: ${totals}.`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--color-border)" />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)">{short(t)}</text>
          </g>
        ))}
        {rows.map((r, i) => {
          let acc = 0;
          const x = pad.l + i * bw + bw * 0.15;
          const total = CHANNELS.reduce((a, c) => a + r[c], 0);
          return (
            <g key={r.day}>
              <title>{`${r.day}\n${CHANNELS.map((c) => `${CHANNEL_LABEL[c]}: ${rupiah(r[c])}`).join("\n")}\nTotal: ${rupiah(total)}`}</title>
              {CHANNELS.map((c, ci) => {
                const y0 = y(acc), y1 = y(acc + r[c]);
                acc += r[c];
                // 2px gap between stacked segments
                return r[c] > 0 ? (
                  <rect key={c} x={x} width={bw * 0.7} y={y1} height={Math.max(0, y0 - y1 - (ci < 2 ? 1 : 0))} fill={FILL[c]} rx={ci === 2 || acc === total ? 2 : 0} />
                ) : null;
              })}
              {(i % Math.ceil(rows.length / 10) === 0 || i === rows.length - 1) && (
                <text x={x + bw * 0.35} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--color-muted)">{r.day.slice(8)}/{r.day.slice(5, 7)}</text>
              )}
            </g>
          );
        })}
      </svg>
      </div>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted">
        {CHANNELS.map((c) => (
          <span key={c} className="flex items-center gap-1.5">
            <span aria-hidden className={`size-2.5 rounded-[2px] ${SWATCH[c]}`} /> {CHANNEL_LABEL[c]}
          </span>
        ))}
      </div>
    </div>
  );
}
