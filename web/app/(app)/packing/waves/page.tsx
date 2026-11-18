import { Layers } from "lucide-react";
import Link from "next/link";
import { WaveBuilder, type WaveCandidate } from "@/components/fulfilment/wave-builder";
import { Card, Empty, PageHeader } from "@/components/ui";
import { getDB } from "@/lib/data";
import { listTags, listWaves } from "@/lib/fulfilment/common";
import { waveCandidates, waveProgress } from "@/lib/fulfilment/waves";
import { dateTime, STATUS_LABEL } from "@/lib/format";
import { PackingTabs } from "../tabs";

export default async function WavesPage() {
  const db = await getDB();
  const waves = [...listWaves(db)].sort((a, b) => (a.status === b.status ? b.createdAt.localeCompare(a.createdAt) : a.status === "open" ? -1 : 1));
  const tags = listTags(db);
  const candidates: WaveCandidate[] = waveCandidates(db)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((o) => ({
      id: o.id,
      externalOrderId: o.externalOrderId,
      buyerName: o.buyerName,
      warehouseId: o.warehouseId,
      warehouseName: db.warehouses.find((w) => w.id === o.warehouseId)?.name ?? o.warehouseId,
      units: o.items.reduce((a, i) => a + i.qty, 0),
      status: STATUS_LABEL[o.status],
      tags: (o.tags ?? []).map((t) => tags.find((x) => x.id === t)?.name).filter(Boolean).join(", "),
    }));

  return (
    <>
      <PageHeader title="Packing" subtitle="Gabungkan beberapa pesanan dalam satu wave supaya picker cukup sekali jalan ke rak." />
      <PackingTabs current="waves" waves={waves.filter((w) => w.status === "open").length} />
      <div className="grid gap-4 md:gap-5 xl:grid-cols-2">
        <Card title="Buat wave baru" description="Pesanan Perlu Diproses atau Siap Kirim yang belum masuk wave terbuka">
          <WaveBuilder candidates={candidates} />
        </Card>
        <Card title="Daftar wave">
          {waves.length === 0 ? (
            <Empty icon={<Layers aria-hidden />} title="Belum ada wave">Pilih pesanan di samping lalu Buat wave untuk mendapat pick list gabungan.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {waves.map((w) => {
                const p = waveProgress(db, w);
                return (
                  <li key={w.id}>
                    <Link href={`/packing/waves/${w.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 hover:bg-surface-2 md:px-5">
                      <span className="min-w-0 flex-1">
                        <span className="code font-medium">{w.number}</span>
                        <span className="block text-xs text-muted">{w.orderIds.length} pesanan · {p.units} unit · {dateTime(w.createdAt)}</span>
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${w.status === "open" ? "bg-warning-soft text-warning" : "bg-success-soft text-success"}`}>
                        {w.status === "open" ? `Diambil ${p.picked}/${p.lines}` : "Selesai diambil"}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
