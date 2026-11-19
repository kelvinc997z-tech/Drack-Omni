"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useId, useSyncExternalStore } from "react";
import { THEME_KEY } from "./theme-script";

type Pref = "light" | "dark" | "system";

const listeners = new Set<() => void>();
function read(): Pref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}
function apply(pref: Pref) {
  try {
    if (pref === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, pref);
  } catch {
    // Storage blocked: still switch the theme for this page view.
  }
  const dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const OPTIONS: { value: Pref; label: string; Icon: typeof Sun }[] = [
  { value: "light", label: "Terang", Icon: Sun },
  { value: "dark", label: "Gelap", Icon: Moon },
  { value: "system", label: "Sistem", Icon: Monitor },
];

/** Three-way theme switch (Terang / Gelap / Sistem), a native radio group so arrow keys work. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const pref = useSyncExternalStore(subscribe, read, () => "system" as Pref);
  const name = useId();
  return (
    <fieldset className={`flex overflow-hidden rounded-md border border-border-strong ${className}`}>
      <legend className="sr-only">Tema tampilan</legend>
      {OPTIONS.map(({ value, label, Icon }) => (
        <label
          key={value}
          className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 px-2 text-xs font-medium transition-colors duration-150 not-first:border-l not-first:border-border has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring md:min-h-8 ${
            pref === value ? "bg-primary font-semibold text-on-primary" : "text-neutral-strong hover:bg-surface-2 hover:text-fg"
          }`}
        >
          <input type="radio" name={name} value={value} checked={pref === value} onChange={() => apply(value)} className="sr-only" />
          <Icon aria-hidden className="size-3.5" />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

const NEXT: Record<Pref, Pref> = { light: "dark", dark: "system", system: "light" };

/** Compact icon button for the navigation rail: cycles Terang, Gelap, Sistem. */
export function ThemeCycleButton({ className = "", children, withLabel = false }: { className?: string; children?: React.ReactNode; withLabel?: boolean }) {
  const pref = useSyncExternalStore(subscribe, read, () => "system" as Pref);
  const current = OPTIONS.find((o) => o.value === pref)!;
  const next = OPTIONS.find((o) => o.value === NEXT[pref])!;
  return (
    <button type="button" onClick={() => apply(next.value)} aria-label={`Tema: ${current.label}. Ganti ke ${next.label}`} className={className}>
      <current.Icon aria-hidden className={withLabel ? "size-4 shrink-0" : "size-[18px]"} strokeWidth={1.75} />
      {withLabel && (
        <span aria-hidden className="flex-1 text-left max-lg:hidden">
          Tema: {current.label}
        </span>
      )}
      {children}
    </button>
  );
}
