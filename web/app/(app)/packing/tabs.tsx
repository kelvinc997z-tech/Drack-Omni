import Link from "next/link";

export function PackingTabs({ current, waves }: { current: "scan" | "waves"; waves: number }) {
  return (
    <nav aria-label="Fulfilment" className="mb-4 md:mb-5">
      <ul className="seg">
        <li><Link href="/packing" aria-current={current === "scan" ? "page" : undefined} className="seg-item">Scan packing</Link></li>
        <li>
          <Link href="/packing/waves" aria-current={current === "waves" ? "page" : undefined} className="seg-item">
            Wave picking<span className="seg-count">{waves}</span>
          </Link>
        </li>
      </ul>
    </nav>
  );
}
