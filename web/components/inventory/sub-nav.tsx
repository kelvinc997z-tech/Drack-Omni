"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Segmented sub-navigation for an area (Pembelian, Stok). Exact match, or prefix when `prefix` is set. */
export function SubNav({ label, items }: { label: string; items: { href: string; label: string; prefix?: boolean }[] }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className="no-print mb-5 overflow-x-auto md:mb-6">
      <ul className="seg">
        {items.map((i) => {
          const active = path === i.href || (!!i.prefix && path.startsWith(`${i.href}/`));
          return (
            <li key={i.href}>
              <Link href={i.href} aria-current={active ? "page" : undefined} className="seg-item">
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
