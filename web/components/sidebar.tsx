"use client";

import {
  ChartColumn,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plug,
  ReceiptText,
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

export type NavItem = { href: string; label: string; short: string; Icon: LucideIcon; count?: keyof NavCounts };

// Grouped by how often staff open them: daily work first, setup last.
export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Harian",
    items: [
      { href: "/dashboard", label: "Dashboard", short: "Dashboard", Icon: LayoutDashboard },
      { href: "/orders", label: "Pesanan", short: "Pesanan", Icon: ReceiptText, count: "toProcess" },
      { href: "/packing", label: "Packing & Wave", short: "Packing", Icon: ScanLine },
      { href: "/returns", label: "Retur", short: "Retur", Icon: Undo2 },
      { href: "/inventory", label: "Stok & Gudang", short: "Stok", Icon: Warehouse },
      { href: "/stocktake", label: "Stock Opname", short: "Opname", Icon: ClipboardCheck },
      { href: "/pos", label: "Kasir (POS)", short: "Kasir", Icon: ScanBarcode },
    ],
  },
  {
    label: "Katalog",
    items: [
      { href: "/products", label: "Produk (Master SKU)", short: "Produk", Icon: Package },
      { href: "/listings", label: "Listing Marketplace", short: "Listing", Icon: Store, count: "unmapped" },
      { href: "/purchasing", label: "Pembelian & Pemasok", short: "Pembelian", Icon: ShoppingBasket },
    ],
  },
  {
    label: "Analisis",
    items: [
      { href: "/reports", label: "Laporan", short: "Laporan", Icon: ChartColumn },
      { href: "/finance", label: "Keuangan", short: "Keuangan", Icon: Wallet },
    ],
  },
  {
    label: "Sistem",
    items: [
      { href: "/stores", label: "Toko Terhubung", short: "Toko", Icon: Plug },
      { href: "/users", label: "Pengguna", short: "Pengguna", Icon: Users },
      { href: "/settings", label: "Pengaturan", short: "Pengaturan", Icon: Settings },
    ],
  },
];
export const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

/** Nav groups without the pages this role cannot open (empty groups dropped). Server actions enforce the same map. */
export function navGroupsFor(role: Role | undefined) {
  const r = role ?? "owner";
  return NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => canSeePath(r, i.href)) })).filter((g) => g.items.length);
}
const BOTTOM = ["/dashboard", "/orders", "/inventory", "/products"].map((h) => NAV_ITEMS.find((i) => i.href === h)!);

export const COUNT_LABEL: Record<keyof NavCounts, string> = { toProcess: "perlu diproses", unmapped: "belum di-mapping" };
const COUNT_TONE: Record<keyof NavCounts, string> = { toProcess: "bg-warning text-on-warning", unmapped: "bg-danger text-on-danger" };

export function isActive(path: string, href: string) {
  return path === href || path.startsWith(href + "/");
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

const RAIL_BTN =
  "group relative grid size-11 place-items-center rounded-full text-rail-fg transition-colors duration-150 hover:bg-rail-hover hover:text-white focus-visible:outline-white";

/** Desktop and tablet (md and up): slim floating dark icon rail. Labels live in tooltips and accessible names. */
export function Sidebar({ counts, role }: { counts: NavCounts; role?: Role }) {
  const path = usePathname();
  return (
    <aside className="no-print fixed top-4 bottom-4 left-4 z-40 hidden w-[72px] flex-col items-center rounded-[28px] border border-rail-line bg-rail py-4 shadow-lg md:flex">
      <Link href="/dashboard" aria-label="Drack Omni, ke Dashboard" className="group relative grid size-11 place-items-center rounded-2xl bg-white text-[17px] font-bold text-rail focus-visible:outline-white">
        <span aria-hidden>D</span>
        <span aria-hidden className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-rail-active ring-2 ring-rail" />
        <Tip>Drack Omni</Tip>
      </Link>

      <nav aria-label="Menu utama" className="mt-5 flex flex-1 flex-col items-center">
        {navGroupsFor(role).map((g, gi) => (
          <div key={g.label} className="flex flex-col items-center">
            {gi > 0 && <span aria-hidden className="my-2.5 h-px w-6 bg-rail-line" />}
            <ul className="flex flex-col items-center gap-1.5">
              {g.items.map(({ href, label, Icon, count }) => {
                const active = isActive(path, href);
                const n = count ? counts[count] : 0;
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      aria-label={n > 0 ? `${label}, ${n} ${COUNT_LABEL[count!]}` : label}
                      className={`${RAIL_BTN} ${active ? "bg-rail-active text-white shadow-[0_6px_16px_-4px_rgb(37_99_235/0.6)] hover:bg-rail-active" : ""}`}
                    >
                      <Icon aria-hidden className="size-[19px]" strokeWidth={active ? 2.1 : 1.75} />
                      {n > 0 && (
                        <span aria-hidden className={`absolute -top-0.5 -right-0.5 min-w-[18px] rounded-full px-1 text-center text-[10px] leading-[18px] font-bold tabular-nums ring-2 ring-rail ${COUNT_TONE[count!]}`}>
                          {n > 99 ? "99+" : n}
                        </span>
                      )}
                      <Tip>{label}</Tip>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="mt-4 flex flex-col items-center gap-1.5">
        <button type="button" onClick={openSearch} aria-label="Cari (Ctrl+K)" className={RAIL_BTN}>
          <Search aria-hidden className="size-[18px]" strokeWidth={1.75} />
          <Tip>Cari</Tip>
        </button>
        <ThemeCycleButton className={RAIL_BTN}>
          <Tip>Ganti tema</Tip>
        </ThemeCycleButton>
        <form action={logoutAction}>
          <button type="submit" className={RAIL_BTN}>
            <LogOut aria-hidden className="size-[18px]" strokeWidth={1.75} />
            <span className="sr-only">Keluar</span>
            <Tip>Keluar</Tip>
          </button>
        </form>
      </div>
    </aside>
  );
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
  return (
    <div className="space-y-5">
      {navGroupsFor(role).map((g) => (
        <div key={g.label}>
          <p className="mb-1.5 px-4 text-[11px] font-semibold text-muted">{g.label}</p>
          <ul className="space-y-1">
            {g.items.map(({ href, label, Icon, count }) => {
              const active = isActive(path, href);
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
  const moreActive = !BOTTOM.some((i) => isActive(path, i.href));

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
        <ul className="grid grid-cols-5">
          {BOTTOM.map(({ href, short, Icon, count }) => {
            const active = isActive(path, href);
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
