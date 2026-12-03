"use client";

import { Bell, ChevronRight, CornerDownLeft, Menu, Package, ReceiptText, Search, Settings, ShieldX, Store, type LucideIcon } from "lucide-react";
import { LogoMark } from "@/components/logo";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { activeItem, Avatar, COUNT_LABEL, ModeNote, NAV_HUBS, NAV_ITEMS, openMenu, openSearch, UserBox, type NavCounts, type NavUser } from "./sidebar";
import { HubTabs } from "./top-nav";
import { canSeePath, type Role } from "@/lib/auth/roles";
import { ThemeToggle } from "./theme-toggle";

function hidePopover(el: Element | null) {
  (el?.closest("[popover]") as HTMLElement | null)?.hidePopover?.();
}

const POP =
  "no-print fixed inset-auto top-16 right-2 m-0 w-[min(22rem,calc(100vw-1rem))] rounded-xl border border-soft-line soft-bar p-0 text-fg shadow-[0_0_0_1px_var(--color-soft-edge),var(--shadow-lg)] md:right-4 lg:right-6";

/**
 * Top bar, the app's only navigation chrome on desktop: a soft strip, sticky, so content scrolls under it.
 * Left: wordmark, demo flag, then the hub tabs (lg and up; dropdowns for hubs with several pages).
 * Tablet (md to lg): a menu button that opens the same sheet as the phone Menu, and the current page name.
 * Right: date (very wide screens), search (field from 1520px, icon below; Ctrl/Cmd+K), work-queue
 * notifications, settings and the account menu (theme, mode, Keluar).
 */
export function TopBar({ today, mode, counts, user }: { today: string; mode: "demo" | "live"; counts: NavCounts; user: NavUser }) {
  const path = usePathname();
  const item = activeItem(path) ?? (path === "/akses-ditolak" ? { label: "Akses ditolak", Icon: ShieldX, href: path } : NAV_ITEMS[0]!);
  const hub = NAV_HUBS.find((h) => h.items.length > 1 && h.items.some((i) => i.href === item.href));
  const pending = counts.toProcess + counts.unmapped + counts.approvals;
  const notifId = useId();
  const accountId = useId();

  return (
    <header className="no-print sticky top-0 z-30 border-b border-soft-line soft-bar shadow-[0_10px_20px_-14px_var(--neu-dark)]">
      <div className="mx-auto flex h-16 max-w-[1520px] items-center justify-between gap-3 px-4 md:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2 lg:gap-4">
          <button type="button" onClick={openMenu} className="icon-btn -ml-2 max-md:hidden lg:hidden" aria-label="Buka menu" aria-haspopup="dialog">
            <Menu aria-hidden className="size-5" />
          </button>
          <Link href="/dashboard" className="flex min-h-11 shrink-0 items-center gap-2 font-serif text-[18px] font-bold tracking-tight" aria-label="Drack Omni, ke Dashboard">
            <LogoMark size={30} className="shrink-0" />
            Drack Omni
          </Link>
          {mode === "demo" && <span className="tag shrink-0 bg-warning-soft text-warning">Mode demo</span>}
          <p className="flex min-w-0 items-center gap-1.5 text-sm max-md:hidden lg:hidden">
            {hub && hub.label !== item.label && (
              <>
                <span className="text-muted">{hub.label}</span>
                <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted" />
              </>
            )}
            <span className="truncate font-semibold text-fg">{item.label}</span>
          </p>
          <HubTabs counts={counts} role={user.role} />
        </div>

        <div className="flex shrink-0 items-center gap-1 md:gap-1.5">
          <p className="mr-2 text-xs whitespace-nowrap text-muted tabular-nums max-[1800px]:hidden">{today}</p>
          <button
            type="button"
            onClick={openSearch}
            className="soft-inset mr-1 hidden h-10 w-64 items-center gap-2 rounded-full border border-border-strong pr-1.5 pl-3 text-left text-sm text-muted transition-colors duration-150 hover:border-neutral-strong hover:text-fg min-[1520px]:flex"
          >
            <Search aria-hidden className="size-4 shrink-0" />
            <span className="flex-1 truncate">Cari halaman, pesanan, SKU</span>
            <kbd className="rounded-sm border border-border px-1.5 font-sans text-[12px] font-semibold text-neutral-strong">Ctrl K</kbd>
          </button>
          <button type="button" onClick={openSearch} className="icon-btn min-[1520px]:hidden" aria-label="Cari (Ctrl+K)" title="Cari (Ctrl K)">
            <Search aria-hidden className="size-[18px]" />
          </button>

          <button type="button" popoverTarget={notifId} className="icon-btn" aria-label={pending ? `Notifikasi, ${pending} perlu tindakan` : "Notifikasi"}>
            <Bell aria-hidden className="size-[18px]" />
            {pending > 0 && (
              <span aria-hidden className="absolute top-1 right-0.5 min-w-4 rounded-sm bg-danger px-0.5 text-center text-[11px] leading-4 font-bold text-on-danger tabular-nums md:top-0 md:-right-0.5">
                {pending > 99 ? "99+" : pending}
              </span>
            )}
          </button>
          <div id={notifId} popover="auto" className={POP}>
            <p className="border-b border-rule px-4 py-3 font-serif text-base font-semibold">Perlu tindakan</p>
            {pending === 0 ? (
              <p className="px-4 py-6 text-sm text-muted">Tidak ada pekerjaan tertunda. Semua pesanan sudah diproses, semua listing sudah di-mapping, dan tidak ada PO yang menunggu persetujuan Anda.</p>
            ) : (
              <ul className="divide-y divide-border">
                {(
                  [
                    { key: "toProcess", href: "/orders?status=to_process", label: "Pesanan perlu diproses" },
                    { key: "unmapped", href: "/listings?filter=unmapped", label: "Listing belum di-mapping" },
                    { key: "approvals", href: "/purchasing/approvals", label: "PO menunggu persetujuan Anda" },
                  ] as const
                ).map(({ key, href, label }) =>
                  counts[key] > 0 ? (
                    <li key={key}>
                      <Link href={href} onClick={(e) => hidePopover(e.currentTarget)} className="flex min-h-12 items-center gap-3 px-4 text-sm hover:bg-surface-2">
                        <span className="flex-1 font-medium">{label}</span>
                        <span className={`text-base font-semibold tabular-nums ${key === "unmapped" ? "text-danger" : "text-warning"}`}>
                          {counts[key]}
                          <span className="sr-only"> {COUNT_LABEL[key]}</span>
                        </span>
                        <ChevronRight aria-hidden className="size-4 text-muted" />
                      </Link>
                    </li>
                  ) : null,
                )}
              </ul>
            )}
          </div>

          {canSeePath(user.role ?? "owner", "/settings") && (
            <Link href="/settings" className="icon-btn max-md:hidden" aria-label="Pengaturan">
              <Settings aria-hidden className="size-[18px]" />
            </Link>
          )}

          <button type="button" popoverTarget={accountId} className="ml-1 flex min-h-11 items-center gap-2 rounded-md md:min-h-9" aria-label={`Akun: ${user.name || user.email}`}>
            <Avatar user={user} className="size-9 text-xs md:size-8" />
          </button>
          <div id={accountId} popover="auto" className={POP}>
            <div className="space-y-3 p-4">
              <UserBox user={user} />
              <ThemeToggle />
              <ModeNote mode={mode} />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

type Result = { id: string; label: string; hint: string; href: string; Icon: LucideIcon };

/** Ctrl/Cmd+K palette: jump to a page, or search orders, products and listings by keyword. */
export function CommandPalette({ role }: { role?: Role } = {}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();

  useEffect(() => {
    const open = () => {
      setQ("");
      setActive(0);
      if (!dialog.current?.open) dialog.current?.showModal();
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("drack:search", open);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("drack:search", open);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const results = useMemo<Result[]>(() => {
    const term = q.trim();
    const lower = term.toLowerCase();
    const pages: Result[] = NAV_ITEMS.filter((i) => canSeePath(role ?? "owner", i.href)).filter((i) => !lower || i.label.toLowerCase().includes(lower) || i.short.toLowerCase().includes(lower)).map((i) => ({
      id: i.href,
      label: i.label,
      hint: "Buka halaman",
      href: i.href,
      Icon: i.Icon,
    }));
    if (!term) return pages;
    const enc = encodeURIComponent(term);
    return [
      { id: "orders", label: `Cari pesanan "${term}"`, hint: "No. pesanan, pembeli, SKU, resi", href: `/orders?status=all&q=${enc}`, Icon: ReceiptText },
      { id: "products", label: `Cari produk "${term}"`, hint: "Nama atau SKU", href: `/products?q=${enc}`, Icon: Package },
      { id: "listings", label: `Cari listing "${term}"`, hint: "Judul listing marketplace", href: `/listings?q=${enc}`, Icon: Store },
      ...pages,
    ];
  }, [q, role]);

  const go = (r: Result | undefined) => {
    if (!r) return;
    dialog.current?.close();
    router.push(r.href);
  };
  const current = Math.min(active, results.length - 1);

  return (
    <dialog
      ref={dialog}
      aria-label="Cari"
      onClick={(e) => {
        if (e.target === e.currentTarget) dialog.current?.close();
      }}
      className="no-print m-auto mt-[12vh] w-[min(36rem,calc(100vw-1.5rem))] max-w-none rounded-xl border border-soft-line soft-bar p-0 text-fg shadow-[0_0_0_1px_var(--color-soft-edge),var(--shadow-lg)] backdrop:bg-overlay"
    >
      <div className="flex items-center gap-3 border-b border-border px-4">
        <Search aria-hidden className="size-5 shrink-0 text-muted" />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={results.length ? `${listId}-${current}` : undefined}
          aria-label="Cari halaman, pesanan, produk, atau listing"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, results.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              go(results[current]);
            }
          }}
          placeholder="Ketik nama halaman, no. pesanan, atau SKU…"
          className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
        />
        <kbd className="hidden rounded-sm border border-border px-1.5 font-sans text-[12px] font-semibold text-muted sm:block">Esc</kbd>
      </div>
      <ul id={listId} role="listbox" aria-label="Hasil" className="max-h-[50vh] overflow-y-auto py-1">
        {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Tidak ada halaman dengan nama itu.</li>}
        {results.map((r, i) => (
          <li
            key={r.id}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === current}
            onMouseMove={() => setActive(i)}
            onClick={() => go(r)}
            className={`relative flex min-h-12 cursor-pointer items-center gap-3 px-4 ${i === current ? "bg-primary-soft before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-primary" : ""}`}
          >
            <r.Icon aria-hidden className={`size-4 shrink-0 ${i === current ? "text-primary" : "text-muted"}`} />
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-sm font-medium ${i === current ? "text-primary" : ""}`}>{r.label}</span>
              <span className="block truncate text-xs text-muted">{r.hint}</span>
            </span>
            {i === current && <CornerDownLeft aria-hidden className="size-4 shrink-0 text-primary" />}
          </li>
        ))}
      </ul>
    </dialog>
  );
}
