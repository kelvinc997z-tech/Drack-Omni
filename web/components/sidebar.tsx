"use client";

import {
  ChartColumn,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plug,
  ReceiptText,
  Settings,
  Store,
  Warehouse,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { logoutAction } from "@/app/auth-actions";
import { ThemeToggle } from "./theme-toggle";

export type NavCounts = { toProcess: number; unmapped: number };

type Item = { href: string; label: string; short: string; Icon: LucideIcon; count?: keyof NavCounts };

// Grouped by how often staff open them: daily work first, setup last.
const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: "Harian",
    items: [
      { href: "/dashboard", label: "Dashboard", short: "Dashboard", Icon: LayoutDashboard },
      { href: "/orders", label: "Pesanan", short: "Pesanan", Icon: ReceiptText, count: "toProcess" },
      { href: "/inventory", label: "Stok & Gudang", short: "Stok", Icon: Warehouse },
    ],
  },
  {
    label: "Katalog",
    items: [
      { href: "/products", label: "Produk (Master SKU)", short: "Produk", Icon: Package },
      { href: "/listings", label: "Listing Marketplace", short: "Listing", Icon: Store, count: "unmapped" },
    ],
  },
  { label: "Analisis", items: [{ href: "/reports", label: "Laporan", short: "Laporan", Icon: ChartColumn }] },
  {
    label: "Sistem",
    items: [
      { href: "/stores", label: "Toko Terhubung", short: "Toko", Icon: Plug },
      { href: "/settings", label: "Pengaturan", short: "Pengaturan", Icon: Settings },
    ],
  },
];
const ALL = GROUPS.flatMap((g) => g.items);
const BOTTOM = ["/dashboard", "/orders", "/inventory", "/products"].map((h) => ALL.find((i) => i.href === h)!);

const COUNT_LABEL: Record<keyof NavCounts, string> = { toProcess: "perlu diproses", unmapped: "belum di-mapping" };

function isActive(path: string, href: string) {
  return path === href || path.startsWith(href + "/");
}

function Brand() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 rounded-md">
      <span aria-hidden className="grid size-8 place-items-center rounded-md bg-primary text-sm font-bold text-on-primary">D</span>
      <span className="leading-tight">
        <span className="block text-[15px] font-semibold tracking-tight">Drack Omni</span>
        <span className="block text-[11px] text-muted">Shopee · TikTok Shop · Tokopedia</span>
      </span>
    </Link>
  );
}

export type NavUser = { name: string; email: string };

function UserBox({ user }: { user: NavUser }) {
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{user.name || user.email}</p>
        <p className="truncate text-xs text-muted">{user.email}</p>
      </div>
      <form action={logoutAction}>
        <button type="submit" className="btn btn-sm">
          <LogOut aria-hidden className="size-4" /> Keluar
        </button>
      </form>
    </div>
  );
}

function ModeNote({ mode }: { mode: "demo" | "live" }) {
  return (
    <p className="text-xs text-muted">
      Mode{" "}
      <span className={`font-semibold ${mode === "live" ? "text-success" : "text-warning"}`}>
        {mode === "live" ? "LIVE (API asli)" : "DEMO (data contoh)"}
      </span>
    </p>
  );
}

function NavList({ path, counts, onNavigate }: { path: string; counts: NavCounts; onNavigate?: () => void }) {
  return (
    <div className="space-y-5">
      {GROUPS.map((g) => (
        <div key={g.label}>
          <p className="mb-1 px-3 text-[11px] font-semibold text-muted">{g.label}</p>
          <ul className="space-y-0.5">
            {g.items.map(({ href, label, Icon, count }) => {
              const active = isActive(path, href);
              const n = count ? counts[count] : 0;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex min-h-11 items-center gap-3 rounded-md px-3 text-sm transition-colors duration-150 md:min-h-9 ${
                      active
                        ? "bg-primary-soft font-semibold text-primary before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-primary"
                        : "text-neutral-strong hover:bg-surface-2 hover:text-fg"
                    }`}
                  >
                    <Icon aria-hidden className="size-[18px] shrink-0" strokeWidth={active ? 2.25 : 1.75} />
                    <span className="flex-1">{label}</span>
                    {n > 0 && (
                      <span
                        className={`min-w-6 rounded-sm px-1.5 py-px text-center text-[11px] font-semibold tabular-nums ${
                          count === "unmapped" ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning"
                        }`}
                      >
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

/** Desktop rail (md and up). */
export function Sidebar({ mode, counts, user }: { mode: "demo" | "live"; counts: NavCounts; user: NavUser }) {
  const path = usePathname();
  return (
    <aside className="no-print sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border bg-surface md:flex">
      <div className="px-5 pt-5 pb-6">
        <Brand />
      </div>
      <nav aria-label="Menu utama" className="flex-1 overflow-y-auto px-3 pb-4">
        <NavList path={path} counts={counts} />
      </nav>
      <div className="space-y-3 border-t border-border p-4">
        <UserBox user={user} />
        <ThemeToggle />
        <ModeNote mode={mode} />
      </div>
    </aside>
  );
}

/** Phone and small tablet: compact top bar, bottom tab bar for daily screens, full menu in a sheet. */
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

  return (
    <>
      <header className="no-print flex h-14 items-center justify-between border-b border-border bg-surface px-4 md:hidden">
        <Brand />
        <span className={`rounded-sm px-2 py-1 text-[11px] font-semibold ${mode === "live" ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}>
          {mode === "live" ? "LIVE" : "DEMO"}
        </span>
      </header>

      <nav
        aria-label="Navigasi cepat"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="grid grid-cols-5">
          {BOTTOM.map(({ href, short, Icon, count }) => {
            const active = isActive(path, href);
            const n = count ? counts[count] : 0;
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${active ? "text-primary" : "text-muted"}`}
                >
                  {active && <span aria-hidden className="absolute inset-x-4 top-0 h-[3px] rounded-b-full bg-primary" />}
                  <span className="relative">
                    <Icon aria-hidden className="size-5" strokeWidth={active ? 2.25 : 1.75} />
                    {n > 0 && (
                      <span className="absolute -top-1.5 left-3.5 min-w-4 rounded-sm bg-warning px-1 text-center text-[10px] leading-4 font-bold text-surface tabular-nums">
                        {n}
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
            <button
              ref={trigger}
              type="button"
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={open}
              className={`relative flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${moreActive ? "text-primary" : "text-muted"}`}
            >
              {moreActive && <span aria-hidden className="absolute inset-x-4 top-0 h-[3px] rounded-b-full bg-primary" />}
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
        className="no-print m-0 mt-auto h-auto max-h-[88dvh] w-full max-w-none rounded-t-xl bg-surface p-0 text-fg shadow-lg backdrop:bg-overlay open:animate-[sheet-in_200ms_var(--ease-out)] md:hidden"
      >
        {open && (
          <div className="flex max-h-[88dvh] flex-col">
            <div className="flex items-center justify-between border-b border-border px-4 py-2">
              <p className="text-sm font-semibold">Menu</p>
              <button type="button" onClick={close} className="btn-ghost btn-icon" aria-label="Tutup menu">
                <X aria-hidden className="size-5" />
              </button>
            </div>
            <nav aria-label="Menu utama" className="overflow-y-auto px-3 py-4">
              <NavList path={path} counts={counts} onNavigate={close} />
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
