import { SearchX } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card mx-auto mt-8 max-w-lg p-6 text-center">
      <div className="mx-auto mb-3 grid size-11 place-items-center rounded-full bg-primary-soft text-primary">
        <SearchX aria-hidden className="size-5" />
      </div>
      <h1 className="text-lg font-semibold">Data tidak ditemukan</h1>
      <p className="mt-1 text-sm text-muted">SKU atau halaman ini tidak ada, atau sudah dihapus.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Link href="/products" className="btn-primary">Lihat semua produk</Link>
        <Link href="/dashboard" className="btn">Ke Dashboard</Link>
      </div>
    </div>
  );
}
