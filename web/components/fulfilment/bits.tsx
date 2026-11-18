import { Tag } from "lucide-react";
import { RETURN_STATUS_LABEL } from "@/lib/fulfilment/common";
import type { OrderTag, ReturnStatus, TagColor } from "@/lib/types";

// Shared by server and client components (no hooks).

export const TAG_TONE: Record<TagColor, string> = {
  primary: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  neutral: "bg-surface-3 text-neutral-strong",
};

export function TagChip({ tag, className = "" }: { tag: OrderTag; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${TAG_TONE[tag.color]} ${className}`}>
      <Tag aria-hidden className="size-3" />
      {tag.name}
    </span>
  );
}

export function TagList({ ids, tags }: { ids?: string[]; tags: OrderTag[] }) {
  const list = (ids ?? []).map((id) => tags.find((t) => t.id === id)).filter((t): t is OrderTag => !!t);
  if (!list.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      <span className="sr-only">Tag:</span>
      {list.map((t) => <TagChip key={t.id} tag={t} />)}
    </span>
  );
}

const RETURN_TONE: Record<ReturnStatus, string> = {
  requested: "bg-warning-soft text-warning",
  received: "bg-info-soft text-info",
  completed: "bg-success-soft text-success",
  rejected: "bg-danger-soft text-danger",
};

export function ReturnBadge({ status }: { status: ReturnStatus }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${RETURN_TONE[status]}`}>{RETURN_STATUS_LABEL[status]}</span>;
}
