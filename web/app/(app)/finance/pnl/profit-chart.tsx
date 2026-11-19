import { rupiah } from "@/lib/format";
import { monthLabel } from "../ui";

/**
 * Net profit per month: one series, so no legend; bars grow up from zero for profit and down
 * for loss. Pure SVG like RevenueChart; each bar has a native tooltip and the table below the
 * chart is its table view.
 */
export function ProfitChart({ rows }: { rows: { month: string; net: number; revenue: number }[] }) {
  if (!rows.length || rows.every((r) => r.net === 0 && r.revenue === 0)) {
    return <p className="py-12 text-center text-sm text-muted">Belum ada transaksi di periode ini.</p>;
  }
  const W = 760, H = 240, pad = { l: 64, r: 8, t: 22, b: 28 };
  const maxV = Math.max(0, ...rows.map((r) => r.net));
  const minV = Math.min(0, ...rows.map((r) => r.net));
  const span = Math.max(1, maxV - minV);
  const step = Math.pow(10, Math.floor(Math.log10(span)));
  const top = Math.ceil(maxV / step) * step;
  const bottom = Math.floor(minV / step) * step;
  const range = Math.max(1, top - bottom);
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * ((top - v) / range);
  const ticks = Array.from({ length: 5 }, (_, i) => bottom + (range * i) / 4);
  const short = (v: number) => {
    const a = Math.abs(v), s = v < 0 ? "−" : "";
    return a >= 1e6 ? `${s}${(a / 1e6).toFixed(a % 1e6 ? 1 : 0)} jt` : a >= 1e3 ? `${s}${Math.round(a / 1e3)} rb` : `${s}${a}`;
  };
  const bw = (W - pad.l - pad.r) / rows.length;
  const barW = Math.min(64, bw * 0.6);
  const labels = rows.length <= 8;
  const summary = rows.map((r) => `${monthLabel(r.month)} ${rupiah(r.net)}`).join(", ");

  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[880px] min-w-[520px]" role="img" aria-label={`Grafik laba bersih per bulan: ${summary}.`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--color-border)" />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="12" fill="var(--color-muted)">{short(t)}</text>
          </g>
        ))}
        <line x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} stroke="var(--color-border-strong)" />
        {rows.map((r, i) => {
          const cx = pad.l + i * bw + bw / 2;
          const y0 = y(0), y1 = y(r.net);
          const h = Math.abs(y1 - y0);
          return (
            <g key={r.month}>
              <title>{`${monthLabel(r.month)}\nOmzet: ${rupiah(r.revenue)}\nLaba bersih: ${rupiah(r.net)}`}</title>
              {/* Hit area larger than the bar so the tooltip is easy to reach. */}
              <rect x={pad.l + i * bw} y={pad.t} width={bw} height={H - pad.t - pad.b} fill="transparent" />
              {h > 0 && <rect x={cx - barW / 2} y={Math.min(y0, y1)} width={barW} height={h} rx={3} fill={r.net < 0 ? "var(--color-danger)" : "var(--color-primary)"} />}
              {labels && (
                <text x={cx} y={r.net < 0 ? y1 + 14 : y1 - 6} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--color-fg)">{short(r.net)}</text>
              )}
              <text x={cx} y={H - 8} textAnchor="middle" fontSize="12" fill="var(--color-muted)">{monthLabel(r.month)}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
