"use client";

import {
  Banknote,
  Barcode,
  CalendarClock,
  Coins,
  Hammer,
  Truck,
  Bot,
  Clock,
  Contact,
  ChartColumn,
  ClipboardCheck,
  Factory,
  FilePlus,
  FileText,
  Grid3x3,
  Handshake,
  HandCoins,
  Landmark,
  Layers,
  LayoutDashboard,
  Lightbulb,
  Link2,
  LogOut,
  Menu,
  Package,
  PackagePlus,
  PenLine,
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
  Tags,
  TicketPercent,
  TrendingUp,
  Undo2,
  UserRound,
  Users,
  Wallet,
  Warehouse,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { canSeePath, ROLE_LABEL, type Role } from "@/lib/auth/roles";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { logoutAction } from "@/app/auth-actions";
import { ThemeToggle } from "./theme-toggle";

/** `approvals`: POs waiting for this user's approval (only counted for users who can approve). */
export type NavCounts = { toProcess: number; unmapped: number; approvals: number };
/** `business`: the tenant's name, shown in the account menu. */
export type NavUser = { name: string; email: string; role?: Role; business?: string };

/** `tab: false` keeps a page (a create form with its own back link) out of the section tabs. */
export type NavItem = { href: string; label: string; short: string; Icon: LucideIcon; count?: keyof NavCounts; tab?: false };
/** A top-bar hub tab. Its pages open from the tab's dropdown, the section tabs above the page title, and the phone menu. */
export type NavHub = { id: string; label: string; Icon: LucideIcon; items: NavItem[] };

// Nine hubs, daily work first, setup last (AI pages are Owner/Admin only). From lg to xl the last three fold into "Lainnya" in the top bar.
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
    id: "sales",
    label: "Penjualan",
    Icon: Handshake,
    items: [
      { href: "/customers", label: "Pelanggan", short: "Pelanggan", Icon: UserRound },
      { href: "/sales/quotes", label: "Penawaran", short: "Penawaran", Icon: FileText },
      { href: "/sales/invoices", label: "Faktur penjualan", short: "Faktur", Icon: ReceiptText },
      { href: "/sales/receivables", label: "Piutang", short: "Piutang", Icon: HandCoins },
      { href: "/repairs", label: "Servis & garansi", short: "Servis", Icon: Wrench },
      { href: "/sales/promos", label: "Promo, voucher & poin", short: "Promo", Icon: TicketPercent },
      { href: "/sales/pricelists", label: "Daftar harga & grup", short: "Harga", Icon: Tags },
      { href: "/sales/tax", label: "PPN (rekap)", short: "PPN", Icon: Landmark },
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
      { href: "/purchasing", label: "Purchase order", short: "Pembelian", Icon: ShoppingBasket, count: "approvals" },
      { href: "/purchasing/restock", label: "Saran restock", short: "Restock", Icon: PackagePlus },
      { href: "/purchasing/suppliers", label: "Pemasok", short: "Pemasok", Icon: Factory },
      { href: "/lots", label: "Batch & kedaluwarsa", short: "Kedaluwarsa", Icon: CalendarClock },
      { href: "/production", label: "Produksi (BoM)", short: "Produksi", Icon: Hammer },
      { href: "/landed-costs", label: "Biaya tambahan pembelian", short: "Biaya beli", Icon: Coins },
      { href: "/dropship", label: "Dropship", short: "Dropship", Icon: Truck },
    ],
  },
  {
    id: "catalog",
    label: "Katalog",
    Icon: Package,
    items: [
      { href: "/products", label: "Produk (Master SKU)", short: "Produk", Icon: Package },
      { href: "/listings", label: "Listing marketplace", short: "Listing", Icon: Store, count: "unmapped" },
      { href: "/labels", label: "Label barcode", short: "Label", Icon: Barcode },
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
      { href: "/finance/payables", label: "Hutang pemasok", short: "Hutang", Icon: HandCoins },
      { href: "/finance/pnl", label: "Laba rugi", short: "Laba rugi", Icon: Scale },
    ],
  },
  {
    id: "ai",
    label: "AI",
    Icon: Bot,
    items: [
      { href: "/ai", label: "Agent pesanan", short: "Agent", Icon: Bot },
      { href: "/ai/mapping", label: "Mapping SKU", short: "Mapping", Icon: Link2 },
      { href: "/ai/forecast", label: "Ramalan stok", short: "Ramalan", Icon: TrendingUp },
      { href: "/ai/insight", label: "Insight", short: "Insight", Icon: Lightbulb },
      { href: "/ai/seo", label: "SEO listing", short: "SEO", Icon: PenLine },
    ],
  },
  {
    id: "admin",
    label: "Admin",
    Icon: Settings,
    items: [
      { href: "/team/attendance", label: "Absensi", short: "Absensi", Icon: Clock },
      { href: "/team", label: "Karyawan", short: "Karyawan", Icon: Contact },
      { href: "/team/payroll", label: "Gaji tim", short: "Gaji", Icon: Banknote },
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

export const COUNT_LABEL: Record<keyof NavCounts, string> = { toProcess: "perlu diproses", unmapped: "belum di-mapping", approvals: "PO menunggu persetujuan" };
const COUNT_TONE: Record<keyof NavCounts, string> = { toProcess: "bg-warning-soft text-warning", unmapped: "bg-danger-soft text-danger", approvals: "bg-warning-soft text-warning" };

/** Pending work for a hub (sum of its pages' counts) and the count kind that sets its tone. */
export function hubCount(hub: NavHub, counts: NavCounts) {
  const keys = new Set(hub.items.map((i) => i.count).filter((k): k is keyof NavCounts => !!k));
  return { n: [...keys].reduce((sum, k) => sum + counts[k], 0), key: [...keys][0] };
}

/** Count tag with its meaning for screen readers ("6 perlu diproses"). */
export function CountTag({ k, n }: { k: keyof NavCounts; n: number }) {
  return (
    <span className={`min-w-5 rounded-sm px-1 text-center text-[12px] leading-[18px] font-bold tabular-nums ${COUNT_TONE[k]}`}>
      {n > 99 ? "99+" : n}
      <span className="sr-only"> {COUNT_LABEL[k]}</span>
    </span>
  );
}

/** Opens the command palette mounted in the top bar (top bar and phone menu share it). */
export function openSearch() {
  window.dispatchEvent(new Event("drack:search"));
}

/** Opens the menu sheet (MobileNav) from the tablet top bar. */
export function openMenu() {
  window.dispatchEvent(new Event("drack:menu"));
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
                className={`inline-flex min-h-11 items-center rounded-md px-3.5 text-[14.5px] whitespace-nowrap transition-shadow duration-150 md:min-h-10 ${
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
    <div className="space-y-3">
      {user.business && (
        <p className="min-w-0">
          <span className="eyebrow block">Bisnis</span>
          <span className="block truncate text-sm font-semibold">{user.business}</span>
        </p>
      )}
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
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-primary font-semibold text-on-primary ${className}`}>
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

/** Phones (below md): a soft bottom bar for the daily screens. The full menu sheet also opens from the
 * top-bar menu button on tablets (md to lg) through the `drack:menu` event (openMenu). */
export function MobileNav({ mode, counts, user }: { mode: "demo" | "live"; counts: NavCounts; user: NavUser }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  // Whatever opened the sheet (bottom-bar Menu on phones, the top-bar menu button on tablets) gets focus back.
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onOpen = () => {
      opener.current = document.activeElement as HTMLElement | null;
      setOpen(true);
    };
    window.addEventListener("drack:menu", onOpen);
    return () => window.removeEventListener("drack:menu", onOpen);
  }, []);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const close = () => {
    setOpen(false);
    (opener.current ?? trigger.current)?.focus();
  };
  const bottom = BOTTOM_HREFS.filter((h) => canSeePath(user.role ?? "owner", h)).map((h) => NAV_ITEMS.find((i) => i.href === h)!);
  const current = activeItem(path);
  const inBottom = (href: string) => current?.href === href;
  const moreActive = !bottom.some((i) => inBottom(i.href));

  // Active: blue text, heavier glyph and a 2px bar on the top edge.
  const cell = (active: boolean) =>
    `relative flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[12px] ${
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
                      <span className={`absolute -top-1.5 left-3.5 min-w-4 rounded-sm px-0.5 text-center text-[11px] leading-4 font-bold tabular-nums ${COUNT_TONE[count!]}`}>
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
            <button ref={trigger} type="button" onClick={() => {
                opener.current = trigger.current;
                setOpen(true);
              }} aria-haspopup="dialog" aria-expanded={open} className={cell(moreActive)}>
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
        className="no-print m-0 mt-auto h-auto max-h-[88dvh] w-full max-w-none rounded-t-xl soft-bar p-0 text-fg shadow-lg backdrop:bg-overlay open:animate-[sheet-in_200ms_var(--ease-out)] md:mx-auto md:max-w-xl lg:hidden"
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
