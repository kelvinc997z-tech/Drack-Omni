"use client";

import { useRef, type ReactNode } from "react";
import { useScrollActiveIntoView } from "./sidebar";

/**
 * Horizontally scrolling tab strip (status filters on phones). Scrolls the aria-current tab into
 * view whenever `activeKey` changes, so the selected status is never hidden off-screen.
 */
export function ScrollTabs({ label, activeKey, className = "", children }: { label: string; activeKey: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useScrollActiveIntoView(ref, activeKey);
  return (
    <nav ref={ref} aria-label={label} className={`overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}>
      {children}
    </nav>
  );
}
