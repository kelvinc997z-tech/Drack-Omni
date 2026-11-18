import { PackingStation, type QueueItem } from "@/components/fulfilment/packing-station";
import { PageHeader } from "@/components/ui";
import { getDB } from "@/lib/data";
import { listWaves } from "@/lib/fulfilment/common";
import { STATUS_LABEL } from "@/lib/format";
import { PackingTabs } from "./tabs";

export default async function PackingPage() {
  const db = await getDB();
  const queue: QueueItem[] = db.orders
    .filter((o) => (o.status === "to_process" || o.status === "ready_to_ship") && !o.packedAt)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, 100)
    .map((o) => ({ id: o.id, externalOrderId: o.externalOrderId, trackingNo: o.trackingNo, buyerName: o.buyerName, units: o.items.reduce((a, i) => a + i.qty, 0), status: STATUS_LABEL[o.status] }));
  return (
    <>
      <PageHeader title="Packing" subtitle="Scan pesanan, lalu scan setiap barang. Pesanan yang lengkap langsung ditandai dipacking dan, bila perlu, diatur pengirimannya." />
      <PackingTabs current="scan" waves={listWaves(db).filter((w) => w.status === "open").length} />
      <PackingStation queue={queue} />
    </>
  );
}
