import { PAYOUT_STATUS_LABEL } from "@/lib/finance/settlement";
import type { PayoutStatus } from "@/lib/types";

const TONE: Record<PayoutStatus, string> = {
  pending: "bg-surface-3 text-neutral-strong",
  settled: "bg-success-soft text-success",
  mismatch: "bg-danger-soft text-danger",
};

export function PayoutStatusBadge({ status, resolved }: { status: PayoutStatus; resolved?: boolean }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${TONE[status]}`}>
      {PAYOUT_STATUS_LABEL[status]}
      {resolved ? " (selisih dicatat)" : ""}
    </span>
  );
}

/** Jakarta month label, e.g. "Nov 2026". */
export function monthLabel(key: string) {
  return new Date(`${key}-15T00:00:00+07:00`).toLocaleDateString("id-ID", { month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
}
