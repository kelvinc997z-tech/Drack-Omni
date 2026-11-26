import type { InsightRun } from "@/lib/ai/types";

/** The text part of an insight: lists of trends, best stores/SKUs, anomalies and recommendations. */
export function InsightLists({ run, compact = false }: { run: InsightRun; compact?: boolean }) {
  const groups: [string, string[]][] = compact
    ? [["Rekomendasi", run.recommendations.slice(0, 2)]]
    : [
        ["Tren", run.trends],
        ["Toko terbaik", run.bestStores],
        ["SKU terbaik", run.bestSkus],
        ["Anomali", run.anomalies],
        ["Rekomendasi", run.recommendations],
      ];
  return (
    <div className={compact ? "space-y-3" : "grid gap-5 md:grid-cols-2"}>
      {groups
        .filter(([, items]) => items.length)
        .map(([title, items]) => (
          <section key={title} aria-label={title}>
            <h3 className="eyebrow mb-1.5">{title}</h3>
            <ul className="list-disc space-y-1 pl-5 text-[15px]">
              {items.map((t, i) => <li key={i}>{t}</li>)}
            </ul>
          </section>
        ))}
    </div>
  );
}
