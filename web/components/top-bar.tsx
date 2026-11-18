"use client";

import { Bell, CornerDownLeft, Package, ReceiptText, Search, Settings, ShieldX, Store, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { activeItem, Avatar, COUNT_LABEL, ModeNote, NAV_ITEMS, openSearch, UserBox, type NavCounts, type NavUser } from "./sidebar";
import { canSeePath, type Role } from "@/lib/auth/roles";
import { ThemeToggle } from "./theme-toggle";

function hidePopover(el: Element | null) {
  (el?.closest("[popover]") as HTMLElement | null)?.hidePopover?.();
}

const POP =
  "no-print fixed inset-auto top-[72px] right-4 m-0 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface p-0 text-fg shadow-lg md:top-[84px] md:right-6 lg:right-8";

/**
 * Top bar: date line and current page on the left; search pill (Ctrl/Cmd+K),
 * work-queue notifications, settings and the account menu on the right.
 */
export function TopBar({ today, mode, counts, user }: { today: string; mode: "demo" | "live"; counts: NavCounts; user: NavUser }) {
  const path = usePathname();
  const item = activeItem(path) ?? (path === "/akses-ditolak" ? { label: "Akses ditolak", Icon: ShieldX } : NAV_ITEMS[0]!);
  const pending = counts.toProcess + counts.unmapped;
  const notifId = useId();
  const accountId = useId();

  return (
    <header className="no-print flex items-center justify-between gap-3 pt-4 pb-2 md:pt-6">
      <div className="min-w-0">
        <p className="text-xs text-muted">{today}</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-fg">
          <item.Icon aria-hidden className="size-4 shrink-0 text-muted" strokeWidth={2} />
          <span className="truncate">{item.label}</span>
          {mode === "demo" && <span className="ml-1 rounded-full bg-warning-soft px-2 py-px text-[11px] font-semibold text-warning">Demo</span>}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={openSearch}
          className="hidden h-10 w-56 items-center gap-2 rounded-full border border-border-strong bg-surface pr-1.5 pl-3.5 text-left text-sm text-muted shadow-xs transition-colors duration-150 hover:border-neutral-strong hover:text-fg md:flex lg:w-80"
        >
          <Search aria-hidden className="size-4 shrink-0" />
          <span className="flex-1 truncate">Cari halaman, pesanan, SKU…</span>
          <kbd className="rounded-full bg-surface-2 px-2 py-0.5 font-sans text-[11px] font-semibold text-neutral-strong">⌘K</kbd>
        </button>
        <button type="button" onClick={openSearch} className="icon-btn md:hidden" aria-label="Cari">
          <Search aria-hidden className="size-[18px]" />
        </button>

        <button type="button" popoverTarget={notifId} className="icon-btn" aria-label={pending ? `Notifikasi, ${pending} perlu tindakan` : "Notifikasi"}>
          <Bell aria-hidden className="size-[18px]" />
          {pending > 0 && <span aria-hidden className="absolute top-2 right-2.5 size-2 rounded-full bg-danger ring-2 ring-surface" />}
        </button>
        <div id={notifId} popover="auto" className={POP}>
          <p className="border-b border-border px-4 py-3 text-sm font-semibold">Perlu tindakan</p>
          {pending === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted">Tidak ada pekerjaan tertunda. Pesanan dan listing aman.</p>
          ) : (
            <ul className="p-2">
              {(
                [
                  { key: "toProcess", href: "/orders?status=to_process", label: "Pesanan perlu diproses", Icon: ReceiptText },
                  { key: "unmapped", href: "/listings?filter=unmapped", label: "Listing belum di-mapping", Icon: Store },
                ] as const
              ).map(({ key, href, label, Icon }) =>
                counts[key] > 0 ? (
                  <li key={key}>
                    <Link href={href} onClick={(e) => hidePopover(e.currentTarget)} className="flex min-h-12 items-center gap-3 rounded-lg px-2 hover:bg-surface-2">
                      <span aria-hidden className={`grid size-9 place-items-center rounded-full ${key === "toProcess" ? "bg-warning-soft text-warning" : "bg-danger-soft text-danger"}`}>
                        <Icon className="size-4" />
                      </span>
                      <span className="flex-1 text-sm">{label}</span>
                      <span className="text-sm font-semibold tabular-nums">
                        {counts[key]}
                        <span className="sr-only"> {COUNT_LABEL[key]}</span>
                      </span>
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

        <button type="button" popoverTarget={accountId} className="rounded-full" aria-label={`Akun: ${user.name || user.email}`}>
          <Avatar user={user} className="size-11 text-sm md:size-10" />
        </button>
        <div id={accountId} popover="auto" className={POP}>
          <div className="space-y-3 p-4">
            <UserBox user={user} />
            <ThemeToggle />
            <ModeNote mode={mode} />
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
      className="no-print m-auto mt-[12vh] w-[min(36rem,calc(100vw-1.5rem))] max-w-none rounded-xl border border-border bg-surface p-0 text-fg shadow-lg backdrop:bg-overlay"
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
        <kbd className="hidden rounded-full bg-surface-2 px-2 py-0.5 font-sans text-[11px] font-semibold text-muted sm:block">Esc</kbd>
      </div>
      <ul id={listId} role="listbox" aria-label="Hasil" className="max-h-[50vh] overflow-y-auto p-2">
        {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Tidak ada halaman dengan nama itu.</li>}
        {results.map((r, i) => (
          <li
            key={r.id}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === current}
            onMouseMove={() => setActive(i)}
            onClick={() => go(r)}
            className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 ${i === current ? "bg-primary-soft" : ""}`}
          >
            <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-full ${i === current ? "bg-primary text-on-primary" : "bg-surface-2 text-muted"}`}>
              <r.Icon className="size-4" />
            </span>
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
