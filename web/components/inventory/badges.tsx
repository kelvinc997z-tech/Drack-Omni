import type { PurchaseOrder, Stocktake } from "@/lib/types";

const PO_TONE: Record<PurchaseOrder["status"], string> = {
  draft: "bg-surface-3 text-neutral-strong",
  ordered: "bg-primary-soft text-primary",
  partial: "bg-warning-soft text-warning",
  received: "bg-success-soft text-success",
  cancelled: "bg-danger-soft text-danger",
};
export const PO_LABEL: Record<PurchaseOrder["status"], string> = {
  draft: "Draft",
  ordered: "Dipesan",
  partial: "Diterima sebagian",
  received: "Selesai",
  cancelled: "Dibatalkan",
};

export function PoStatusBadge({ status }: { status: PurchaseOrder["status"] }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${PO_TONE[status]}`}>{PO_LABEL[status]}</span>;
}

const SO_TONE: Record<Stocktake["status"], string> = {
  counting: "bg-warning-soft text-warning",
  posted: "bg-success-soft text-success",
  cancelled: "bg-danger-soft text-danger",
};
export const SO_LABEL: Record<Stocktake["status"], string> = { counting: "Sedang dihitung", posted: "Diposting", cancelled: "Dibatalkan" };

export function StocktakeBadge({ status }: { status: Stocktake["status"] }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${SO_TONE[status]}`}>{SO_LABEL[status]}</span>;
}

/** Bin code chip (monospace, quiet). */
export function BinChip({ code }: { code: string | null }) {
  return code ? <span className="code rounded-sm bg-surface-2 px-1.5 py-0.5 text-neutral-strong">{code}</span> : <span className="text-xs text-muted">Belum diatur</span>;
}
