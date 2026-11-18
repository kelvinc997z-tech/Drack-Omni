import Link from "next/link";
import { PAYOUT_STATUS_LABEL } from "@/lib/finance/settlement";
import type { PayoutStatus } from "@/lib/types";

const TABS = [
  { href: "/finance/payouts", label: "Pencairan" },
  { href: "/finance/expenses", label: "Pengeluaran" },
  { href: "/finance/pnl", label: "Laba rugi" },
];

/** Section tabs shared by the three finance pages. */
export function FinanceTabs({ current }: { current: string }) {
  return (
    <nav aria-label="Bagian keuangan" className="mb-5 -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <ul className="seg">
        {TABS.map((t) => (
          <li key={t.href}>
            <Link href={t.href} aria-current={current === t.href ? "page" : undefined} className="seg-item">
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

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
