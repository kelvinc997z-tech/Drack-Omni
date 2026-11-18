import type { ReactNode } from "react";
import { ORDER_CHANNEL_LABEL, type OrderChannel } from "@/lib/fulfilment/common";
import { STATUS_LABEL } from "@/lib/format";
import type { OrderStatus } from "@/lib/types";

// Shared by server and client components (no hooks, no "use client" needed).

const CHANNEL_MARK: Record<OrderChannel, string> = {
  shopee: "bg-ch-shopee",
  tiktok: "bg-ch-tiktok",
  tokopedia: "bg-ch-tokopedia",
  manual: "bg-ch-manual",
};

/** Channel identity: brand-colored square mark plus the name, so color is never the only cue. */
export function ChannelBadge({ channel, compact = false }: { channel: OrderChannel; compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap text-neutral-strong">
      <span aria-hidden className={`size-2.5 shrink-0 rounded-[2px] ${CHANNEL_MARK[channel]}`} />
      {compact ? <span className="sr-only">{ORDER_CHANNEL_LABEL[channel]}</span> : ORDER_CHANNEL_LABEL[channel]}
    </span>
  );
}

/** Order status tone follows the fulfilment flow: waiting (neutral), act now (warning), next step (primary), in transit (info), done, cancelled. */
export const STATUS_TONE: Record<OrderStatus, string> = {
  unpaid: "bg-surface-3 text-neutral-strong",
  to_process: "bg-warning-soft text-warning",
  ready_to_ship: "bg-primary-soft text-primary",
  shipped: "bg-info-soft text-info",
  completed: "bg-success-soft text-success",
  cancelled: "bg-danger-soft text-danger",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_TONE[status]}`}>{STATUS_LABEL[status]}</span>;
}

/** Empty state: says why it is empty and, when possible, the one action that fills it. */
export function Empty({ children, title, icon, action }: { children?: ReactNode; title?: string; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      {icon && <div className="mb-3 grid size-12 place-items-center rounded-full bg-primary-soft text-primary [&>svg]:size-5">{icon}</div>}
      {title && <p className="text-sm font-semibold text-fg">{title}</p>}
      {children && <div className="mt-1 max-w-sm text-sm text-muted">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
