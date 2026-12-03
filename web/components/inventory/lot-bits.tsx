import { dateOnly } from "@/lib/format";
import { daysToExpiry, lotState, LOT_STATE_LABEL, type LotState } from "@/lib/inventory/lots";
import type { StockLot } from "@/lib/types";

const TONE: Record<LotState, string> = {
  expired: "bg-danger-soft text-danger",
  expiring: "bg-warning-soft text-warning",
  ok: "bg-success-soft text-success",
  unknown: "bg-surface-3 text-neutral-strong",
};

export function LotStateTag({ lot, day, windowDays = 30 }: { lot: Pick<StockLot, "expiry" | "expiredAt">; day: string; windowDays?: number }) {
  const s = lotState(lot, day, windowDays);
  return <span className={`tag ${TONE[s]}`}>{lot.expiredAt && s === "expired" ? "Ditandai kedaluwarsa" : LOT_STATE_LABEL[s]}</span>;
}

/** "12 Des 2026 · 9 hari lagi" / "lewat 3 hari" / "Tanpa tanggal". */
export function ExpiryText({ lot, day }: { lot: Pick<StockLot, "expiry">; day: string }) {
  if (!lot.expiry) return <span className="text-muted">Tanpa tanggal</span>;
  const d = daysToExpiry(lot, day)!;
  return (
    <span className="whitespace-nowrap">
      {dateOnly(`${lot.expiry}T00:00:00+07:00`)}
      <span className={`block text-xs ${d < 0 ? "text-danger" : d <= 30 ? "text-warning" : "text-muted"}`}>{d < 0 ? `lewat ${-d} hari` : d === 0 ? "hari ini" : `${d} hari lagi`}</span>
    </span>
  );
}
