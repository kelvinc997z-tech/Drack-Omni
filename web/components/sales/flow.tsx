import { HowItWorks } from "@/components/how-it-works";
import { Stepper } from "@/components/stepper";

export const SALES_STEPS = [
  { label: "Penawaran", hint: "Kirim harga ke pelanggan lewat WhatsApp, email, atau PDF." },
  { label: "Pesanan", hint: "Pelanggan setuju: jadikan pesanan, stok langsung dipesan." },
  { label: "Faktur", hint: "Tagih penuh atau sebagian. Jatuh tempo mengikuti tempo pelanggan." },
  { label: "Lunas", hint: "Catat DP, cicilan atau pelunasan sampai sisa tagihan nol." },
];

/** Quote → order → invoice → paid, with the "Cara kerja" note. `current`: 0..3; complete when paid. */
export function SalesFlow({ current, complete = false, className = "" }: { current: number; complete?: boolean; className?: string }) {
  return (
    <section className={`card p-4 md:p-5 ${className}`} aria-label="Alur penjualan B2B">
      <Stepper steps={SALES_STEPS} current={current} complete={complete} label="Alur penjualan B2B" />
      <HowItWorks
        className="mt-3"
        items={[
          "Harga penawaran diambil dari daftar harga grup pelanggan. Hanya Owner/Admin yang bisa mengubahnya atau memberi diskon.",
          "Penawaran yang lewat tanggal berlaku tidak bisa dijadikan pesanan. Buat ulang dengan harga terkini.",
          "Omzet dicatat sekali, pada tanggal pesanan, sama seperti pesanan lain. Faktur dan pembayaran hanya mengubah piutang.",
          "Tidak ada pesan yang dikirim dari server: WhatsApp dan email terbuka di perangkat Anda.",
        ]}
      />
    </section>
  );
}
