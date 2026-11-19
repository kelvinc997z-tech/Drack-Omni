"use client";

import {
  ChartColumn,
  ClipboardCheck,
  Factory,
  FilePlus,
  ChevronDown,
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
import { useEffect, useRef, useState } from "react";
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
const COUNT_TONE: Record<keyof NavCounts, string> = { toProcess: "bg-warning-soft text-warning", unmapped: "bg-danger-soft text-danger" };

function hubCount(hub: NavHub, counts: NavCounts) {
  const keys = new Set(hub.items.map((i) => i.count).filter((k): k is keyof NavCounts => !!k));
  return { n: [...keys].reduce((sum, k) => sum + counts[k], 0), key: [...keys][0] };
}

/** Opens the command palette mounted in the top bar (rail, top bar and phone menu share it). */
export function openSearch() {
  window.dispatchEvent(new Event("drack:search"));
}

/** Tooltip for the icon-only column (md to lg). Pure CSS, shown on hover and keyboard focus. */
function Tip({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute top-1/2 left-full z-50 ml-2 -translate-y-1/2 rounded-md bg-fg px-2 py-1 text-xs font-medium whitespace-nowrap text-bg opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 lg:hidden"
    >
      {children}
    </span>
  );
}

// Current page: white text, pressed-in (inset) deeper navy fill and a white bar on the left edge, so the marker
// survives the icon-only column and does not rely on color alone.
const ROW = "group relative flex items-center gap-3 rounded-sm text-[13.5px] transition-colors duration-150 focus-visible:outline-white";
const ROW_OFF = "text-rail-fg hover:bg-rail-hover hover:text-white";
const ROW_ON = "bg-rail-active font-semibold text-white shadow-[inset_3px_3px_7px_rgb(0_0_0/0.5),inset_-2px_-2px_6px_rgb(255_255_255/0.07)] before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-white";

function CountTag({ k, n }: { k: keyof NavCounts; n: number }) {
  return (
    <span className={`min-w-5 rounded-sm px-1 text-center text-[11px] leading-[18px] font-bold tabular-nums ${COUNT_TONE[k]}`}>
      {n > 99 ? "99+" : n}
      <span className="sr-only"> {COUNT_LABEL[k]}</span>
    </span>
  );
}

/**
 * Desktop (lg and up): a labeled navy column. Each hub with several pages is a group whose header
 * collapses it (aria-expanded); the group holding the current page starts open, so the list fits a
 * 768px-tall laptop. Tablet (md to lg): the same column at icon width, one icon per hub, with
 * tooltips; the section tabs above the page title reach the other pages of the hub.
 */
export function Sidebar({ counts, role }: { counts: NavCounts; role?: Role }) {
  const path = usePathname();
  const hubs = navHubsFor(role);
  const current = activeItem(path, hubs.flatMap((h) => h.items));
  const currentHub = hubs.find((h) => h.items.some((i) => i.href === current?.href))?.id;
  // Groups the user opened or closed by hand; everything else follows the current page.
  const [manual, setManual] = useState<Record<string, boolean>>({});
  const isOpen = (id: string) => manual[id] ?? id === currentHub;

  return (
    <aside className="no-print fixed inset-y-0 left-0 z-40 hidden w-16 flex-col border-r border-white/10 bg-rail md:flex lg:w-60">
      <Link
        href="/dashboard"
        aria-label="Drack Omni, ke Dashboard"
        className="group relative flex h-14 shrink-0 items-center gap-2.5 border-b border-rail-line px-4 text-white focus-visible:outline-white focus-visible:-outline-offset-2 max-lg:justify-center lg:px-5"
      >
        <span aria-hidden className="font-serif text-[17px] font-semibold tracking-tight lg:hidden">DO</span>
        <span aria-hidden className="leading-tight max-lg:hidden">
          <span className="block font-serif text-[17px] font-semibold tracking-tight">Drack Omni</span>
          <span className="block text-[11px] text-rail-dim">ERP Shopee · TikTok Shop · Tokopedia</span>
        </span>
        <Tip>Drack Omni</Tip>
      </Link>

      <nav aria-label="Menu utama" className="min-h-0 flex-1 overflow-y-auto px-2 py-3 [scrollbar-width:thin] lg:px-3">
        <ul className="space-y-0.5">
          {hubs.map((h) => {
            const single = h.items.length === 1;
            const { n, key } = hubCount(h, counts);
            const hubActive = h.id === currentHub;
            const open = isOpen(h.id);
            const listId = `nav-${h.id}`;
            return (
              <li key={h.id} className={!single ? "lg:pt-2" : ""}>
                {/* Icon-only column: one entry per hub */}
                <Link
                  href={h.items[0]!.href}
                  aria-current={hubActive ? (path === h.items[0]!.href ? "page" : "true") : undefined}
                  aria-label={n > 0 && key ? `${h.label}, ${n} ${COUNT_LABEL[key]}` : h.label}
                  className={`${ROW} ${hubActive ? ROW_ON : ROW_OFF} h-11 justify-center lg:hidden`}
                >
                  <h.Icon aria-hidden className="size-[18px]" strokeWidth={hubActive ? 2.1 : 1.75} />
                  {n > 0 && key && (
                    <span aria-hidden className={`absolute top-1 right-1 min-w-4 rounded-sm px-0.5 text-center text-[10px] leading-4 font-bold tabular-nums ${COUNT_TONE[key]}`}>
                      {n > 99 ? "99+" : n}
                    </span>
                  )}
                  <Tip>{h.label}</Tip>
                </Link>

                {/* Labeled column */}
                {single ? (
                  <Link
                    href={h.items[0]!.href}
                    aria-current={hubActive && path === h.items[0]!.href ? "page" : undefined}
                    className={`${ROW} ${hubActive ? ROW_ON : ROW_OFF} min-h-[38px] px-3 max-lg:hidden`}
                  >
                    <h.Icon aria-hidden className="size-4 shrink-0" strokeWidth={hubActive ? 2.1 : 1.75} />
                    <span className="flex-1">{h.label}</span>
                  </Link>
                ) : (
                  <div className="max-lg:hidden">
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-controls={listId}
                      onClick={() => setManual((m) => ({ ...m, [h.id]: !open }))}
                      className="flex min-h-8 w-full items-center gap-2 rounded-sm px-3 text-left text-[11px] font-semibold tracking-[0.06em] text-rail-dim uppercase hover:text-white focus-visible:outline-white"
                    >
                      <span className="flex-1">{h.label}</span>
                      {!open && n > 0 && key && <CountTag k={key} n={n} />}
                      <ChevronDown aria-hidden className={`size-3.5 shrink-0 transition-transform duration-150 ${open ? "" : "-rotate-90"}`} />
                    </button>
                    <ul id={listId} hidden={!open} className="space-y-0.5">
                      {h.items.map((i) => {
                        const on = current?.href === i.href;
                        const c = i.count ? counts[i.count] : 0;
                        return (
                          <li key={i.href}>
                            <Link href={i.href} aria-current={on && path === i.href ? "page" : undefined} className={`${ROW} ${on ? ROW_ON : ROW_OFF} min-h-[38px] px-3`}>
                              <i.Icon aria-hidden className="size-4 shrink-0" strokeWidth={on ? 2.1 : 1.75} />
                              <span className="flex-1">{i.label}</span>
                              {c > 0 && i.count && <CountTag k={i.count} n={c} />}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex shrink-0 flex-col gap-0.5 border-t border-rail-line px-2 py-2 lg:px-3">
        <button type="button" onClick={openSearch} aria-label="Cari (Ctrl+K)" className={`${ROW} ${ROW_OFF} min-h-[38px] px-3 max-lg:h-11 max-lg:justify-center`}>
          <Search aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
          <span className="flex-1 text-left max-lg:hidden">Cari</span>
          <kbd className="font-sans text-[11px] text-rail-dim max-lg:hidden">Ctrl K</kbd>
          <Tip>Cari</Tip>
        </button>
        <ThemeCycleButton className={`${ROW} ${ROW_OFF} min-h-[38px] px-3 max-lg:h-11 max-lg:justify-center`} withLabel>
          <Tip>Ganti tema</Tip>
        </ThemeCycleButton>
      </div>
    </aside>
  );
}

/**
 * Section tabs above the page title for hubs with more than one page (Pesanan, Stok, Katalog,
 * Laporan & keuangan, Admin). Shown on the hub's list pages only; detail pages have a back link.
 * Underlined text tabs, like the tab row of a ledger.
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
    <nav ref={ref} aria-label={`Bagian ${hub.label}`} className="no-print -mx-4 mb-5 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:mb-6 md:px-0 [&::-webkit-scrollbar]:hidden">
      <ul className="flex min-w-max items-stretch gap-1.5 md:min-w-0">
        {hub.items.map((i) => {
          const on = i.href === path;
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={on ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-md px-3.5 text-[13.5px] whitespace-nowrap transition-shadow duration-150 md:min-h-10 ${
                  on ? "soft-inset font-semibold text-primary" : "text-muted hover:text-fg hover:shadow-[var(--shadow-raise-sm)]"
                }`}
              >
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
        {mode === "live" ? "live (API marketplace asli)" : "demo (data contoh)"}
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

/** Initials in a square navy tile (no photo: none was supplied). */
export function Avatar({ user, className = "size-9 text-xs" }: { user: NavUser; className?: string }) {
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-md bg-rail font-semibold text-white ${className}`}>
      {initials(user)}
    </span>
  );
}

function NavList({ path, counts, onNavigate, role }: { path: string; counts: NavCounts; onNavigate?: () => void; role?: Role }) {
  const hubs = navHubsFor(role);
  const current = activeItem(path, hubs.flatMap((h) => h.items));
  return (
    <div className="space-y-5">
      {hubs.map((h) => (
        <div key={h.id}>
          {h.items.length > 1 && <p className="eyebrow mb-1 px-3">{h.label}</p>}
          <ul className="divide-y divide-border border-y border-border">
            {h.items.map(({ href, label, Icon, count }) => {
              const active = current?.href === href;
              const n = count ? counts[count] : 0;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex min-h-12 items-center gap-3 px-3 text-[15px] transition-colors duration-150 ${
                      active ? "bg-primary-soft font-semibold text-primary before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-primary" : "text-fg hover:bg-surface-2"
                    }`}
                  >
                    <Icon aria-hidden className="size-[18px] shrink-0" strokeWidth={active ? 2.1 : 1.75} />
                    <span className="flex-1">{label}</span>
                    {n > 0 && <CountTag k={count!} n={n} />}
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

/** Phones (below md): a white bottom bar for the daily screens, full menu in a sheet. */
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

  // Active: blue text, heavier glyph and a 2px bar on the top edge.
  const cell = (active: boolean) =>
    `relative flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] ${
      active ? "font-semibold text-primary before:absolute before:inset-x-3 before:top-0 before:h-[2px] before:bg-primary" : "font-medium text-muted"
    }`;

  return (
    <>
      <nav aria-label="Navigasi cepat" className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-soft-line soft-bar shadow-[0_-10px_20px_-14px_var(--neu-dark)] pb-[env(safe-area-inset-bottom)] md:hidden">
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${bottom.length + 1}, minmax(0, 1fr))` }}>
          {bottom.map(({ href, short, Icon, count }) => {
            const active = inBottom(href);
            const n = count ? counts[count] : 0;
            return (
              <li key={href}>
                <Link href={href} aria-current={active ? "page" : undefined} className={cell(active)}>
                  <span className="relative">
                    <Icon aria-hidden className="size-5" strokeWidth={active ? 2.25 : 1.75} />
                    {n > 0 && (
                      <span className={`absolute -top-1.5 left-3.5 min-w-4 rounded-sm px-0.5 text-center text-[10px] leading-4 font-bold tabular-nums ${COUNT_TONE[count!]}`}>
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
              <Menu aria-hidden className="size-5" strokeWidth={1.75} />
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
        className="no-print m-0 mt-auto h-auto max-h-[88dvh] w-full max-w-none rounded-t-xl soft-bar p-0 text-fg shadow-lg backdrop:bg-overlay open:animate-[sheet-in_200ms_var(--ease-out)] md:hidden"
      >
        {open && (
          <div className="flex max-h-[88dvh] flex-col">
            <div className="flex items-center justify-between border-b border-border py-1 pr-2 pl-4">
              <p className="font-serif text-lg font-semibold">Menu</p>
              <div className="flex items-center">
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
            <nav aria-label="Menu utama" className="overflow-y-auto py-4">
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
