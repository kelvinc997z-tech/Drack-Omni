"use client";

import { useEffect } from "react";

/**
 * Scroll reveal for the landing page: headings, tiles, screenshots and FAQ items fade and rise into
 * place as they enter the viewport; items in the same list follow one another (stagger).
 * Content stays visible without JavaScript and with prefers-reduced-motion (the hidden state only
 * applies once this component has marked the page with .rv-ready, and the CSS skips motion).
 */
const TARGETS = "h2, .lp-tile, .lp-shot, .lp-rv, details, .lp-feature";

export function ScrollReveal({ rootId = "konten" }: { rootId?: string }) {
  useEffect(() => {
    const root = document.getElementById(rootId);
    if (!root || !("IntersectionObserver" in window)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const items = Array.from(root.querySelectorAll<HTMLElement>(TARGETS)).filter(
      // Skip the hero (it has its own animation) and anything inside another revealed block.
      (el) => !el.closest(".lp-hero") && !el.parentElement?.closest(TARGETS),
    );
    for (const el of items) {
      // Stagger siblings of the same kind (cards in a grid, rows in a list), capped so long lists don't lag.
      const siblings = el.parentElement ? Array.from(el.parentElement.children).filter((s) => s.tagName === el.tagName) : [];
      const i = Math.min(Math.max(siblings.indexOf(el), 0), 6);
      el.style.setProperty("--rv-i", String(i));
      el.setAttribute("data-rv", "");
    }
    root.classList.add("rv-ready");

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("rv-in");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [rootId]);

  return null;
}
