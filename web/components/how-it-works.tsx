import { ChevronDown, CircleHelp } from "lucide-react";
import type { ReactNode } from "react";

/**
 * "Cara kerja": a closed-by-default disclosure (native <details>, so Enter/Space and screen readers work
 * without script) with a short numbered explanation. Use it once per flow, under the stepper.
 */
export function HowItWorks({ title = "Cara kerja", items, children, className = "" }: { title?: string; items?: ReactNode[]; children?: ReactNode; className?: string }) {
  return (
    <details className={`how-it-works group ${className}`}>
      <summary className="how-it-works-summary">
        <CircleHelp aria-hidden className="size-4 shrink-0" />
        {title}
        <ChevronDown aria-hidden className="ml-auto size-4 shrink-0 transition-transform duration-150 group-open:rotate-180" />
      </summary>
      <div className="px-3 pt-1 pb-3 text-sm text-neutral-strong">
        {items && (
          <ol className="list-decimal space-y-1.5 pl-5">
            {items.map((it, i) => <li key={i}>{it}</li>)}
          </ol>
        )}
        {children}
      </div>
    </details>
  );
}
