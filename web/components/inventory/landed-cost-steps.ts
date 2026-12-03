import type { Step } from "@/components/stepper";

/** Guided flow of a landed cost (new page and draft page). */
export const LC_STEPS: Step[] = [
  { label: "Pilih PO", hint: "Centang PO yang barangnya sudah diterima dan menanggung biaya ini." },
  { label: "Isi biaya", hint: "Ongkir pemasok, bea masuk, atau biaya lain, dan cara membaginya." },
  { label: "Periksa alokasi", hint: "Lihat bagian tiap SKU dan HPP barunya. Belum ada yang berubah." },
  { label: "Posting ke HPP", hint: "HPP diperbarui dan tercatat sebagai mutasi nilai." },
];
