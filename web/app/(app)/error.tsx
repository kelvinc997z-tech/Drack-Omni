"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

export default function Error({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="card mx-auto mt-8 max-w-lg p-6 text-center">
      <div className="mx-auto mb-3 grid size-11 place-items-center rounded-full bg-danger-soft text-danger">
        <TriangleAlert aria-hidden className="size-5" />
      </div>
      <h1 className="text-lg font-semibold">Halaman ini gagal dimuat</h1>
      <p className="mt-1 text-sm text-muted">
        Data tidak berubah. Coba muat ulang; jika masih gagal, periksa koneksi server atau file data.
        {error.digest && <span className="code mt-2 block">Kode: {error.digest}</span>}
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={() => unstable_retry()} className="btn-primary">
          <RotateCcw aria-hidden className="size-4" />
          Coba lagi
        </button>
        <Link href="/dashboard" className="btn">Ke Dashboard</Link>
      </div>
    </div>
  );
}
