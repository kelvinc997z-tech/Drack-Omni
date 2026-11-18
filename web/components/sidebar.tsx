"use client";

import {
  ChartColumn,
  ClipboardCheck,
  Factory,
  FilePlus,
  Grid3x3,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PackagePlus,
  Plug,
  Receipt,
  ReceiptText,
  Scale,
  ScanBarcode,
  ScanLine,
  Search,
  Settings,
  ShoppingBasket,
  Store,
  Undo2,
  Users,
  Wallet,
  Warehouse,
  X,
  type LucideIcon,
} from "lucide-react";
import { canSeePath, ROLE_LABEL, type Role } from "@/lib/auth/roles";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { logoutAction } from "@/app/auth-actions";
import { ThemeCycleButton, ThemeToggle } from "./theme-toggle";

export type NavCounts = { toProcess: number; unmapped: number };
export type NavUser = { name: string; email: string; role?: Role };

/** `tab: false` keeps a page (a create form with its own back link) out of the section tabs. */
export type NavItem = { href: string; label: string; short: string; Icon: LucideIcon; count?: keyof NavCounts; tab?: false };
/** A rail entry. Its pages open from a flyout on the rail, the section tabs above the page title, and the phone menu. */
export type NavHub = { id: string; label: string; Icon: LucideIcon; items: NavItem[] };

// Seven hubs so the rail fits a 768px-tall laptop screen. Daily work first, setup last.
export const NAV_HUBS: NavHub[] = [
  { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard, items: [{ href: "/dashboard", label: "Dashboard", short: "Dashboard", Icon: LayoutDashboard }] },
  {
    id: "orders",
    label: "Pesanan",
    Icon: ReceiptText,
    items: [
      { href: "/orders", label: "Pesanan", short: "Pesanan", Icon: ReceiptText, count: "toProcess" },
      { href: "/packing", label: "Scan packing", short: "Packing", Icon: ScanLine },
      { href: "/packing/waves", label: "Wave picking", short: "Wave", Icon: Layers },
      { href: "/returns", label: "Retur", short: "Retur", Icon: Undo2 },
      { href: "/orders/new", label: "Pesanan manual", short: "Manual", Icon: FilePlus, tab: false },
    ],
  },
  {
    id: "stock",
    label: "Stok",
    Icon: Warehouse,
    items: [
      { href: "/inventory", label: "Stok & gudang", short: "Stok", Icon: Warehouse },
      { href: "/inventory/bins", label: "Rak gudang", short: "Rak", Icon: Grid3x3 },
      { href: "/stocktake", label: "Stock opname", short: "Opname", Icon: ClipboardCheck },
      { href: "/purchasing", label: "Purchase order", short: "Pembelian", Icon: ShoppingBasket },
      { href: "/purchasing/restock", label: "Saran restock", short: "Restock", Icon: PackagePlus },
      { href: "/purchasing/suppliers", label: "Pemasok", short: "Pemasok", Icon: Factory },
    ],
  },
  {
    id: "catalog",
    label: "Katalog",
    Icon: Package,
    items: [
      { href: "/products", label: "Produk (Master SKU)", short: "Produk", Icon: Package },
      { href: "/listings", label: "Listing marketplace", short: "Listing", Icon: Store, count: "unmapped" },
    ],
  },
  { id: "pos", label: "Kasir (POS)", Icon: ScanBarcode, items: [{ href: "/pos", label: "Kasir (POS)", short: "Kasir", Icon: ScanBarcode }] },
  {
    id: "money",
    label: "Laporan & keuangan",
    Icon: ChartColumn,
    items: [
      { href: "/reports", label: "Laporan penjualan", short: "Laporan", Icon: ChartColumn },
      { href: "/finance/payouts", label: "Pencairan", short: "Pencairan", Icon: Wallet },
      { href: "/finance/expenses", label: "Pengeluaran", short: "Pengeluaran", Icon: Receipt },
      { href: "/finance/pnl", label: "Laba rugi", short: "Laba rugi", Icon: Scale },
    ],
  },
  {
    id: "admin",
    label: "Admin",
    Icon: Settings,
    items: [
      { href: "/stores", label: "Toko terhubung", short: "Toko", Icon: Plug },
      { href: "/users", label: "Pengguna", short: "Pengguna", Icon: Users },
      { href: "/settings", label: "Pengaturan", short: "Pengaturan", Icon: Settings },
    ],
  },
];
export const NAV_ITEMS = NAV_HUBS.flatMap((h) => h.items);

/** Hubs without the pages this role cannot open (empty hubs dropped). Server actions enforce the same map. */
export function navHubsFor(role: Role | undefined) {
  const r = role ?? "owner";
  return NAV_HUBS.map((h) => ({ ...h, items: h.items.filter((i) => canSeePath(r, i.href)) })).filter((h) => h.items.length);
}

export function isActive(path: string, href: string) {
  return path === href || path.startsWith(href + "/");
}

/** The nav item for a path: the longest matching href, so /purchasing/restock beats /purchasing. */
export function activeItem(path: string, items: NavItem[] = NAV_ITEMS) {
  let best: NavItem | undefined;
  for (const i of items) if (isActive(path, i.href) && (!best || i.href.length > best.href.length)) best = i;
  return best;
}

const BOTTOM_HREFS = ["/dashboard", "/orders", "/inventory", "/products"];

export const COUNT_LABEL: Record<keyof NavCounts, string> = { toProcess: "perlu diproses", unmapped: "belum di-mapping" };
const COUNT_TONE: Record<keyof NavCounts, string> = { toProcess: "bg-warning text-on-warning", unmapped: "bg-danger text-on-danger" };

function hubCount(hub: NavHub, counts: NavCounts) {
  const keys = new Set(hub.items.map((i) => i.count).filter((k): k is keyof NavCounts => !!k));
  return { n: [...keys].reduce((sum, k) => sum + counts[k], 0), key: [...keys][0] };
}

/** Opens the command palette mounted in the top bar (rail, top bar and phone menu share it). */
export function openSearch() {
  window.dispatchEvent(new Event("drack:search"));
}

function Tip({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 -translate-x-1 -translate-y-1/2 rounded-md bg-rail px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-white opacity-0 shadow-lg transition-[opacity,transform] duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
    >
      {children}
    </span>
  );
}

const RAIL_BASE = "group relative grid size-11 shrink-0 place-items-center rounded-full transition-colors duration-150 focus-visible:outline-white";
const RAIL_BTN = `${RAIL_BASE} text-rail-fg hover:bg-rail-hover hover:text-white`;
const RAIL_ON = `${RAIL_BASE} bg-rail-active text-white shadow-[0_6px_16px_-4px_rgb(37_99_235/0.6)]`;

/**
 * One rail entry. Hover or keyboard focus opens a flyout beside the rail with the hub's pages
 * (or just the name for a one-page hub). The flyout is position: fixed so the rail can scroll
 * on very short screens without clipping it.
 */
function RailHub({ hub, path, counts, open, onOpen, onClose }: { hub: NavHub; path: string; counts: NavCounts; open: boolean; onOpen: () => void; onClose: () => void }) {
  const li = useRef<HTMLLIElement>(null);
  const [top, setTop] = useState(0);
  const current = activeItem(path, hub.items);
  const active = !!current;
  const { n, key } = hubCount(hub, counts);
  const single = hub.items.length === 1;

  useLayoutEffect(() => {
    if (!open || !li.current) return;
    const r = li.current.getBoundingClientRect();
    const panelH = single ? 44 : 56 + hub.items.length * 44;
    setTop(Math.max(12, Math.min(r.top + (single ? 0 : -8), window.innerHeight - panelH - 12)));
  }, [open, single, hub.items.length]);

  return (
    <li
      ref={li}
      onMouseEnter={onOpen}
      onMouseLeave={onClose}
      onFocus={onOpen}
      onBlur={(e) => {
        if (!li.current?.contains(e.relatedTarget as Node | null)) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          onClose();
          (li.current?.querySelector("a") as HTMLElement | null)?.focus();
        }
      }}
    >
      <Link
        href={hub.items[0]!.href}
        aria-current={active ? (path === hub.items[0]!.href ? "page" : "true") : undefined}
        aria-label={n > 0 && key ? `${hub.label}, ${n} ${COUNT_LABEL[key]}` : hub.label}
        className={active ? RAIL_ON : `${RAIL_BTN} ${open ? "bg-rail-hover text-white" : ""}`}
      >
        <hub.Icon aria-hidden className="size-[19px]" strokeWidth={active ? 2.1 : 1.75} />
        {n > 0 && key && (
          <span aria-hidden className={`absolute -top-0.5 -right-0.5 min-w-[18px] rounded-full px-1 text-center text-[10px] leading-[18px] font-bold tabular-nums ring-2 ring-rail ${COUNT_TONE[key]}`}>
            {n > 99 ? "99+" : n}
          </span>
        )}
      </Link>
      {open &&
        (single ? (
          <span aria-hidden style={{ top }} className="pointer-events-none fixed left-[92px] z-50 flex h-11 items-center">
            <span className="rounded-md bg-rail px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-white shadow-lg">{hub.label}</span>
          </span>
        ) : (
          // pl-2 bridges the gap to the rail so the pointer can travel into the panel.
          <div style={{ top }} className="fixed left-[84px] z-50 pl-2">
            <div className="w-60 rounded-xl border border-rail-line bg-rail p-1.5 text-white shadow-lg">
              <p className="px-3 pt-2 pb-1.5 text-[11px] font-semibold text-rail-fg">{hub.label}</p>
              <ul aria-label={hub.label}>
                {hub.items.map((i) => {
                  const on = current?.href === i.href;
                  const c = i.count ? counts[i.count] : 0;
                  return (
                    <li key={i.href}>
                      <Link
                        href={i.href}
                        onClick={onClose}
                        aria-current={on && path === i.href ? "page" : undefined}
                        className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-150 focus-visible:outline-white ${on ? "bg-rail-active font-semibold text-white" : "text-rail-fg hover:bg-rail-hover hover:text-white"}`}
                      >
                        <i.Icon aria-hidden className="size-4 shrink-0" strokeWidth={on ? 2.1 : 1.75} />
                        <span className="flex-1">{i.label}</span>
                        {c > 0 && i.count && (
                          <span className={`min-w-6 rounded-full px-1.5 text-center text-[11px] leading-5 font-semibold tabular-nums ${COUNT_TONE[i.count]}`}>
                            {c}
                            <span className="sr-only"> {COUNT_LABEL[i.count]}</span>
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        ))}
    </li>
  );
}

/** Desktop and tablet (md and up): slim floating dark icon rail. Labels and sub-pages live in flyouts. */
export function Sidebar({ counts, role }: { counts: NavCounts; role?: Role }) {
  const path = usePathname();
  // The open flyout is tied to the path it opened on, so navigating closes it without an effect.
  const [opened, setOpened] = useState<{ id: string; path: string } | null>(null);
  const openId = opened?.path === path ? opened.id : null;
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const openHub = (id: string) => {
    clearTimeout(closeTimer.current);
    setOpened({ id, path });
  };
  const closeHub = (id: string) => {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpened((cur) => (cur?.id === id ? null : cur)), 120);
  };
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  return (
    <aside className="no-print fixed top-4 bottom-4 left-4 z-40 hidden w-[72px] flex-col items-center rounded-[28px] border border-rail-line bg-rail py-4 shadow-lg md:flex">
      <Link href="/dashboard" aria-label="Drack Omni, ke Dashboard" className="group relative grid size-11 shrink-0 place-items-center rounded-2xl bg-white text-[17px] font-bold text-rail focus-visible:outline-white">
        <span aria-hidden>D</span>
        <span aria-hidden className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-rail-active ring-2 ring-rail" />
        <Tip>Drack Omni</Tip>
      </Link>

      <span aria-hidden className="mt-4 h-px w-6 shrink-0 bg-rail-line" />
      {/* Scrolls only on very short screens; flyouts are fixed so they are never clipped. */}
      <nav aria-label="Menu utama" className="mt-4 flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <ul className="flex flex-col items-center gap-2 py-0.5">
          {navHubsFor(role).map((h) => (
            <RailHub key={h.id} hub={h} path={path} counts={counts} open={openId === h.id} onOpen={() => openHub(h.id)} onClose={() => closeHub(h.id)} />
          ))}
        </ul>
      </nav>

      <div className="mt-3 flex shrink-0 flex-col items-center gap-1.5 border-t border-rail-line pt-3">
        <button type="button" onClick={openSearch} aria-label="Cari (Ctrl+K)" className={RAIL_BTN}>
          <Search aria-hidden className="size-[18px]" strokeWidth={1.75} />
          <Tip>Cari</Tip>
        </button>
        <ThemeCycleButton className={RAIL_BTN}>
          <Tip>Ganti tema</Tip>
        </ThemeCycleButton>
      </div>
    </aside>
  );
}

/**
 * Section tabs above the page title for hubs with more than one page (Pesanan, Stok, Katalog,
 * Laporan & keuangan, Admin). Shown on the hub's list pages only; detail pages have a back link.
 */
export function SectionNav({ role }: { role?: Role }) {
  const path = usePathname();
  const ref = useRef<HTMLElement>(null);
  const tabs = navHubsFor(role)
    .map((h) => ({ ...h, items: h.items.filter((i) => i.tab !== false) }))
    .find((h) => h.items.some((i) => i.href === path));
  useScrollActiveIntoView(ref, path);
  if (!tabs || tabs.items.length < 2) return null;
  const hub = tabs;
  return (
    <nav ref={ref} aria-label={`Bagian ${hub.label}`} className="no-print -mx-4 mb-4 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:mb-5 md:px-0 [&::-webkit-scrollbar]:hidden">
      <ul className="flex min-w-max items-center gap-1">
        {hub.items.map((i) => {
          const on = i.href === path;
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={on ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-[13px] whitespace-nowrap transition-colors duration-150 md:min-h-9 ${
                  on ? "border-border bg-surface font-semibold text-fg shadow-xs" : "border-transparent text-muted hover:bg-surface-2 hover:text-fg"
                }`}
              >
                <i.Icon aria-hidden className={`size-4 shrink-0 ${on ? "text-primary" : ""}`} strokeWidth={on ? 2.1 : 1.75} />
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Scrolls a horizontally scrolling tab strip so its aria-current item is visible (phones). */
export function useScrollActiveIntoView(ref: React.RefObject<HTMLElement | null>, key: unknown) {
  useEffect(() => {
    const box = ref.current;
    const el = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!box || !el || box.scrollWidth <= box.clientWidth) return;
    const b = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (r.left < b.left + 16 || r.right > b.right - 16) box.scrollLeft += r.left - b.left - (b.width - r.width) / 2;
  }, [ref, key]);
}

export function ModeNote({ mode }: { mode: "demo" | "live" }) {
  return (
    <p className="text-xs text-muted">
      Mode{" "}
      <span className={`font-semibold ${mode === "live" ? "text-success" : "text-warning"}`}>
        {mode === "live" ? "LIVE (API asli)" : "DEMO (data contoh)"}
      </span>
    </p>
  );
}

export function UserBox({ user }: { user: NavUser }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar user={user} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{user.name || user.email}</p>
        <p className="truncate text-xs text-muted">
          {user.email}
          {user.role && <> · {ROLE_LABEL[user.role]}</>}
        </p>
      </div>
      <form action={logoutAction}>
        <button type="submit" className="btn btn-sm">
          <LogOut aria-hidden className="size-4" /> Keluar
        </button>
      </form>
    </div>
  );
}

export function initials(user: NavUser) {
  const src = (user.name || user.email.split("@")[0] || "?").replace(/[^\p{L}\p{N}\s]/gu, " ");
  return (
    src
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("") || "?"
  );
}

export function Avatar({ user, className = "size-9 text-xs" }: { user: NavUser; className?: string }) {
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-primary font-semibold text-on-primary ${className}`}>
      {initials(user)}
    </span>
  );
}

function NavList({ path, counts, onNavigate, role }: { path: string; counts: NavCounts; onNavigate?: () => void; role?: Role }) {
  const hubs = navHubsFor(role);
  const current = activeItem(path, hubs.flatMap((h) => h.items));
  return (
    <div className="space-y-4">
      {hubs.map((h) => (
        <div key={h.id}>
          {h.items.length > 1 && <p className="mb-1.5 px-4 text-[11px] font-semibold text-muted">{h.label}</p>}
          <ul className="space-y-1">
            {h.items.map(({ href, label, Icon, count }) => {
              const active = current?.href === href;
              const n = count ? counts[count] : 0;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-12 items-center gap-3 rounded-full px-4 text-[15px] transition-colors duration-150 ${
                      active ? "bg-primary font-semibold text-on-primary" : "text-neutral-strong hover:bg-surface-2 hover:text-fg"
                    }`}
                  >
                    <Icon aria-hidden className="size-[18px] shrink-0" strokeWidth={active ? 2.25 : 1.75} />
                    <span className="flex-1">{label}</span>
                    {n > 0 && (
                      <span className={`min-w-6 rounded-full px-2 py-px text-center text-[11px] font-semibold tabular-nums ${COUNT_TONE[count!]}`}>
                        {n}
                        <span className="sr-only"> {COUNT_LABEL[count!]}</span>
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Phones and small tablets: floating dark bottom bar for daily screens, full menu in a sheet. */
export function MobileNav({ mode, counts, user }: { mode: "demo" | "live"; counts: NavCounts; user: NavUser }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const bottom = BOTTOM_HREFS.filter((h) => canSeePath(user.role ?? "owner", h)).map((h) => NAV_ITEMS.find((i) => i.href === h)!);
  const current = activeItem(path);
  const inBottom = (href: string) => current?.href === href;
  const moreActive = !bottom.some((i) => inBottom(i.href));

  const cell = (active: boolean) =>
    `flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium ${active ? "text-white" : "text-rail-fg"}`;
  const bubble = (active: boolean) =>
    `relative grid h-8 w-12 place-items-center rounded-full transition-colors duration-150 ${active ? "bg-rail-active" : ""}`;

  return (
    <>
      <nav
        aria-label="Navigasi cepat"
        className="no-print fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 rounded-[24px] border border-rail-line bg-rail px-1 shadow-lg md:hidden"
      >
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${bottom.length + 1}, minmax(0, 1fr))` }}>
          {bottom.map(({ href, short, Icon, count }) => {
            const active = inBottom(href);
            const n = count ? counts[count] : 0;
            return (
              <li key={href}>
                <Link href={href} aria-current={active ? "page" : undefined} className={cell(active)}>
                  <span className={bubble(active)}>
                    <Icon aria-hidden className="size-5" strokeWidth={active ? 2.25 : 1.75} />
                    {n > 0 && (
                      <span className={`absolute -top-1 right-0.5 min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-bold tabular-nums ring-2 ring-rail ${COUNT_TONE[count!]}`}>
                        {n > 99 ? "99+" : n}
                        <span className="sr-only"> {COUNT_LABEL[count!]}</span>
                      </span>
                    )}
                  </span>
                  {short}
                </Link>
              </li>
            );
          })}
          <li>
            <button ref={trigger} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open} className={cell(moreActive)}>
              <span className={bubble(moreActive)}>
                <Menu aria-hidden className="size-5" strokeWidth={1.75} />
              </span>
              Menu
            </button>
          </li>
        </ul>
      </nav>

      <dialog
        ref={dialog}
        aria-label="Menu"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        className="no-print m-0 mt-auto h-auto max-h-[88dvh] w-full max-w-none rounded-t-[28px] bg-surface p-0 text-fg shadow-lg backdrop:bg-overlay open:animate-[sheet-in_200ms_var(--ease-out)] md:hidden"
      >
        {open && (
          <div className="flex max-h-[88dvh] flex-col">
            <div className="flex items-center justify-between px-4 pt-3 pb-1">
              <p className="pl-1 text-base font-semibold">Menu</p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    close();
                    openSearch();
                  }}
                  className="btn-ghost btn-icon"
                  aria-label="Cari"
                >
                  <Search aria-hidden className="size-5" />
                </button>
                <button type="button" onClick={close} className="btn-ghost btn-icon" aria-label="Tutup menu">
                  <X aria-hidden className="size-5" />
                </button>
              </div>
            </div>
            <nav aria-label="Menu utama" className="overflow-y-auto px-3 py-3">
              <NavList path={path} counts={counts} onNavigate={close} role={user.role} />
            </nav>
            <div className="space-y-3 border-t border-border p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <UserBox user={user} />
              <ThemeToggle />
              <ModeNote mode={mode} />
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
