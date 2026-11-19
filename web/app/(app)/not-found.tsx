import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mt-4 max-w-xl section-rule">
      <h1 className="font-serif text-2xl font-semibold">Data tidak ditemukan</h1>
      <p className="mt-1 text-sm text-muted">SKU atau halaman ini tidak ada, atau sudah dihapus.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Link href="/products" className="btn-primary">Lihat semua produk</Link>
        <Link href="/dashboard" className="btn">Ke Dashboard</Link>
      </div>
    </div>
  );
}
