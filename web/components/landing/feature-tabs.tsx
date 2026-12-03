"use client";

import { Children, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

/**
 * Feature categories as tabs: one small group of modules on screen at a time instead of every
 * feature in one grid. Panels are server-rendered children; this only switches which one shows.
 * Keyboard: arrow keys move between tabs, Home/End jump (WAI-ARIA tabs pattern).
 */
export function FeatureTabs({ labels, label, children }: { labels: string[]; label: string; children: ReactNode }) {
  const panels = Children.toArray(children);
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const last = labels.length - 1;
    let next = -1;
    if (e.key === "ArrowRight") next = active === last ? 0 : active + 1;
    else if (e.key === "ArrowLeft") next = active === 0 ? last : active - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    if (next < 0) return;
    e.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  }

  return (
    <div className="mt-10">
      <div role="tablist" aria-label={label} className="lp-tabs" onKeyDown={onKey}>
        {labels.map((l, i) => (
          <button
            key={l}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            id={`${id}-tab-${i}`}
            type="button"
            role="tab"
            aria-selected={active === i}
            aria-controls={`${id}-panel-${i}`}
            tabIndex={active === i ? 0 : -1}
            onClick={() => setActive(i)}
            className="lp-tab"
          >
            {l}
          </button>
        ))}
      </div>
      {panels.map((p, i) => (
        <div key={i} id={`${id}-panel-${i}`} role="tabpanel" aria-labelledby={`${id}-tab-${i}`} hidden={active !== i} tabIndex={0} className="mt-6 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7fb0ff]">
          {p}
        </div>
      ))}
    </div>
  );
}
