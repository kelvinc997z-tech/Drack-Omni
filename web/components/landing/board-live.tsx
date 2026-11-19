"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

const READOUT = ["PESANAN MASUK", "STOK DISINKRONKAN", "LABEL DICETAK", "DISERAHKAN KE KURIR", "LABA DIHITUNG"];

/**
 * Runs the hero board only while it is useful: data packets (SVG animateMotion and CSS) and the
 * readout move only while the board is on screen and the tab is visible, and never under
 * prefers-reduced-motion. The board itself is server-rendered and complete without this.
 */
export function BoardLive({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let onScreen = false;
    const update = () => {
      const on = onScreen && !document.hidden && !reduce.matches;
      setLive(on);
      el.querySelectorAll<SVGSVGElement>("svg[data-traces]").forEach((s) => (on ? s.unpauseAnimations() : s.pauseAnimations()));
    };
    const io = new IntersectionObserver(([e]) => {
      onScreen = !!e?.isIntersecting;
      update();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", update);
    reduce.addEventListener("change", update);
    update();
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
      reduce.removeEventListener("change", update);
    };
  }, []);

  return (
    <div ref={ref} data-live={live ? "true" : "false"} className={className}>
      {children}
    </div>
  );
}

/** Display on the chip: cycles through what the board does. Decorative; the headline carries the message. */
export function Readout() {
  const [i, setI] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const id = setInterval(() => {
      const live = ref.current?.closest("[data-live]")?.getAttribute("data-live") === "true";
      if (live) setI((n) => (n + 1) % READOUT.length);
    }, 2200);
    return () => clearInterval(id);
  }, []);
  return (
    <span ref={ref} key={i} className="board-readout-text">
      {READOUT[i]}
    </span>
  );
}
