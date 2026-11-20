"use client";

import { useEffect } from "react";

/**
 * Pointer tilt for the advantage tiles: the card leans toward the cursor and a soft light follows
 * it (CSS vars --rx, --ry, --mx, --my read by .lp-adv in globals.css). Mouse/pen only; nothing on
 * touch or with prefers-reduced-motion.
 */
export function TiltTiles({ selector = ".lp-adv" }: { selector?: string }) {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const tiles = Array.from(document.querySelectorAll<HTMLElement>(selector));
    const cleanups = tiles.map((el) => {
      let frame = 0;
      const move = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width; // 0..1
        const y = (e.clientY - r.top) / r.height;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          el.style.setProperty("--ry", `${((x - 0.5) * 14).toFixed(2)}deg`);
          el.style.setProperty("--rx", `${((0.5 - y) * 12).toFixed(2)}deg`);
          el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
          el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
        });
      };
      const leave = () => {
        cancelAnimationFrame(frame);
        el.style.setProperty("--rx", "0deg");
        el.style.setProperty("--ry", "0deg");
      };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerleave", leave);
      return () => {
        cancelAnimationFrame(frame);
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerleave", leave);
      };
    });
    return () => cleanups.forEach((c) => c());
  }, [selector]);
  return null;
}
