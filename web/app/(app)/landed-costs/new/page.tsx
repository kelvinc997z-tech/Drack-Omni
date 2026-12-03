import { HowItWorks } from "@/components/how-it-works";
import { LandedCostForm } from "@/components/inventory/landed-cost-form";
import { Stepper } from "@/components/stepper";
import { Card, PageHeader } from "@/components/ui";
import { getDB } from "@/lib/data";
import { today } from "@/lib/inventory/lots";
import { LC_STEPS } from "@/components/inventory/landed-cost-steps";

export default async function NewLandedCostPage({ searchParams }: { searchParams: Promise<{ po?: string }> }) {
  const { po } = await searchParams;
  const db = await getDB();
  return (
    <>
      <PageHeader title="Catat biaya tambahan" subtitle="Pilih PO, isi biayanya, lalu periksa pembagiannya sebelum HPP berubah." back={{ href: "/landed-costs", label: "Semua biaya tambahan" }} />
      <Card className="p-4 md:p-5">
        <Stepper steps={LC_STEPS} current={0} label="Langkah biaya tambahan" />
        <HowItWorks
          className="mt-3"
          items={[
            "Biaya dibagi ke setiap barang yang sudah diterima di PO terpilih, menurut nilai, jumlah unit, atau berat.",
            "Menyimpan hanya membuat draft. HPP belum berubah sampai Anda menekan Posting ke HPP.",
            "Saat diposting, HPP baru = (stok saat ini × HPP lama + bagian biaya) ÷ stok saat ini, dijumlah dari semua gudang.",
            "Barang yang sudah terjual tidak dihitung ulang. Bila stoknya habis, biaya tercatat tapi HPP tetap.",
          ]}
        />
      </Card>
      <Card className="mt-4" title="Draft baru">
        <LandedCostForm db={db} preselect={po ? [po] : []} today={today()} />
      </Card>
    </>
  );
}
