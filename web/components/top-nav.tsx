"use client";

import { ChevronDown, Ellipsis } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import type { Role } from "@/lib/auth/roles";
import { activeItem, CountTag as Count, hubCount, navHubsFor, type NavCounts, type NavHub } from "./sidebar";

// Hubs from FOLD_AT on fold into "Lainnya" between lg and xl (1024 to 1279px); with nine hubs, the ones from
// FOLD_WIDE_AT on stay folded below 1480px. The bar never scrolls and never runs under the search icon.
const FOLD_AT = 3;
const FOLD_WIDE_AT = 6;

// Tab look: pressed in (inset well) with blue text for the current hub, raised on hover otherwise.
const TAB = "inline-flex h-11 items-center gap-1.5 rounded-md px-3 text-[14.5px] whitespace-nowrap transition-[color,box-shadow] duration-150";
const TAB_ON = "soft-inset font-semibold text-primary";
const TAB_OFF = "text-neutral-strong hover:text-fg hover:shadow-[var(--shadow-raise-sm)]";

/**
 * Disclosure menu for a tab: the button toggles a panel of links (Enter/Space), ArrowDown opens it and
 * focuses the first link, arrows move between links, Home/End jump, Escape closes and returns focus,
 * and focus leaving the menu or a click outside closes it. Pointer hover opens it after a short delay.
 */
function Menu({ label, active, badge, children, className = "", icon }: { label: string; active: boolean; badge?: ReactNode; children: ReactNode; className?: string; icon?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const panelId = useId();
  const path = usePathname();

  // Close after navigation (adjusting state during render when the path changes, not in an effect).
  const [seenPath, setSeenPath] = useState(path);
  if (seenPath !== path) {
    setSeenPath(path);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const links = () => [...(root.current?.querySelectorAll<HTMLAnchorElement>("[data-menu-panel] a") ?? [])];
  const focusLink = (i: number) => {
    const all = links();
    if (all.length) all[(i + all.length) % all.length]!.focus();
  };

  const onKey = (e: ReactKeyboardEvent) => {
    const all = links();
    const at = all.indexOf(document.activeElement as HTMLAnchorElement);
    if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        requestAnimationFrame(() => focusLink(0));
      } else focusLink(at + 1);
    } else if (e.key === "ArrowUp" && open) {
      e.preventDefault();
      focusLink(at <= 0 ? all.length - 1 : at - 1);
    } else if (open && at >= 0 && (e.key === "Home" || e.key === "End")) {
      e.preventDefault();
      focusLink(e.key === "Home" ? 0 : all.length - 1);
    }
  };

  const hover = (next: boolean) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(next), next ? 120 : 220);
  };

  return (
    <div
      ref={root}
      className={`relative ${className}`}
      onKeyDown={onKey}
      onBlur={(e) => {
        if (!root.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
      onPointerEnter={(e) => e.pointerType === "mouse" && hover(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && hover(false)}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          clearTimeout(timer.current);
          setOpen((o) => !o);
        }}
        className={`${TAB} ${active ? TAB_ON : TAB_OFF}`}
      >
        {icon}
        {label}
        {badge}
        <ChevronDown aria-hidden className={`size-3.5 shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
      </button>
      <div
        id={panelId}
        data-menu-panel
        hidden={!open}
        className="soft-bar absolute top-full left-0 z-40 mt-2 min-w-64 rounded-xl border border-soft-line p-2 shadow-[0_0_0_1px_var(--color-soft-edge),var(--shadow-lg)]"
      >
        {children}
      </div>
    </div>
  );
}

function MenuLinks({ hub, counts, current }: { hub: NavHub; counts: NavCounts; current?: string }) {
  return (
    <ul className="space-y-0.5">
      {hub.items.map((i) => {
        const on = current === i.href;
        const c = i.count ? counts[i.count] : 0;
        return (
          <li key={i.href}>
            <Link
              href={i.href}
              aria-current={on ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-md px-3 text-[14.5px] transition-[color,box-shadow] duration-150 ${on ? "soft-inset font-semibold text-primary" : "text-neutral-strong hover:text-fg hover:shadow-[var(--shadow-raise-sm)]"}`}
            >
              <i.Icon aria-hidden className="size-4 shrink-0" strokeWidth={on ? 2.1 : 1.75} />
              <span className="flex-1">{i.label}</span>
              {c > 0 && i.count && <Count k={i.count} n={c} />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Hub tabs in the top bar (lg and up). Single-page hubs are links; hubs with several pages open a
 * dropdown of their pages. The current hub is pressed in. From lg to xl the last hubs fold into "Lainnya".
 * Role filtering follows navHubsFor (the same map the server enforces).
 */
export function HubTabs({ counts, role }: { counts: NavCounts; role?: Role }) {
  const path = usePathname();
  const hubs = navHubsFor(role);
  const current = activeItem(path, hubs.flatMap((h) => h.items))?.href;
  const hubOf = (h: NavHub) => h.items.some((i) => i.href === current);
  const folded = hubs.slice(FOLD_AT);
  const foldedActive = folded.some(hubOf);
  const foldedCount = folded.reduce((a, h) => a + hubCount(h, counts).n, 0);
  const wideCount = hubs.slice(FOLD_WIDE_AT).reduce((a, h) => a + hubCount(h, counts).n, 0);
  const countTag = (n: number, cls: string) => (n > 0 ? <span className={`min-w-5 rounded-sm bg-warning-soft px-1 text-center text-[12px] leading-[18px] font-bold text-warning tabular-nums ${cls}`}>{n}</span> : null);

  return (
    <nav aria-label="Menu utama" className="min-w-0 max-lg:hidden">
      <ul className="flex items-center gap-1">
        {hubs.map((h, idx) => {
          const active = hubOf(h);
          const { n, key } = hubCount(h, counts);
          const badge = n > 0 && key ? <Count k={key} n={n} /> : null;
          const fold = idx >= FOLD_WIDE_AT ? "hidden min-[1480px]:block" : idx >= FOLD_AT ? "hidden xl:block" : "";
          return (
            <li key={h.id} className={fold}>
              {h.items.length === 1 ? (
                <Link href={h.items[0]!.href} aria-current={active ? "page" : undefined} className={`${TAB} ${active ? TAB_ON : TAB_OFF}`}>
                  {h.label}
                  {badge}
                </Link>
              ) : (
                <Menu label={h.label} active={active} badge={badge}>
                  <MenuLinks hub={h} counts={counts} current={current} />
                </Menu>
              )}
            </li>
          );
        })}
        {folded.length > 0 && (
          <li className="min-[1480px]:hidden">
            <Menu
              label="Lainnya"
              active={foldedActive}
              icon={<Ellipsis aria-hidden className="size-4" />}
              badge={<>{countTag(foldedCount, "xl:hidden")}{countTag(wideCount, "hidden xl:inline")}</>}
            >
              <div className="space-y-2">
                {folded.map((h, i) => (
                  <div key={h.id} className={FOLD_AT + i < FOLD_WIDE_AT ? "xl:hidden" : undefined}>
                    {h.items.length > 1 && <p className="eyebrow px-3 pt-1 pb-1">{h.label}</p>}
                    <MenuLinks hub={h} counts={counts} current={current} />
                  </div>
                ))}
              </div>
            </Menu>
          </li>
        )}
      </ul>
    </nav>
  );
}
