import { PackageCheck, ReceiptText, Warehouse } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { demoLoginEnabled, DEMO_USER, loginSetupProblem } from "@/lib/auth/users";
import { loadSnapshot } from "@/lib/store/snapshot";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk | Drack Omni" };

const POINTS = [
  { Icon: ReceiptText, text: "Pesanan tiga marketplace dalam satu antrean" },
  { Icon: Warehouse, text: "Stok per SKU, dijumlah dari semua gudang" },
  { Icon: PackageCheck, text: "Atur pengiriman dan cetak label sekaligus" },
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reason?: string }> }) {
  const { next, reason } = await searchParams;
  await loadSnapshot(["users"]);
  const setupProblem = loginSetupProblem();
  const demo = !setupProblem && demoLoginEnabled();
  return (
    <main className="grid min-h-dvh bg-bg lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section aria-hidden className="relative m-4 hidden flex-col justify-between overflow-hidden rounded-[28px] bg-rail p-10 text-white lg:flex">
        <div className="flex items-center gap-2.5 text-[15px] font-semibold">
          <span className="grid size-10 place-items-center rounded-2xl bg-white text-base font-bold text-rail">D</span>
          Drack Omni
        </div>
        <div>
          <p className="max-w-md text-[34px] leading-[1.15] font-normal tracking-[-0.02em]">Satu dasbor untuk Shopee, TikTok Shop dan Tokopedia.</p>
          <ul className="mt-8 space-y-3">
            {POINTS.map(({ Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-rail-fg">
                <span className="grid size-9 place-items-center rounded-full bg-rail-active text-white">
                  <Icon className="size-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex items-center gap-4 text-xs text-rail-fg">
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-ch-shopee" />Shopee</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-white" />TikTok Shop</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-ch-tokopedia" />Tokopedia</span>
        </div>
      </section>

      <div className="grid place-items-center px-4 py-12">
        <div className="w-full max-w-[400px]">
          <Link href="/" className="mb-8 flex items-center justify-center gap-2.5 text-[15px] font-semibold lg:hidden">
            <span aria-hidden className="grid size-9 place-items-center rounded-xl bg-primary text-sm font-bold text-on-primary">D</span>
            Drack Omni
          </Link>
          <div className="card p-6 md:p-8">
            <h1 className="text-[28px] leading-tight font-normal tracking-[-0.02em]">Masuk ke dashboard</h1>
            <p className="mt-1.5 text-sm text-muted">Kelola pesanan dan stok Shopee, TikTok Shop & Tokopedia.</p>
            {reason === "nonaktif" && (
              <p role="alert" className="mt-4 rounded-lg bg-danger-soft p-3 text-xs text-danger">Akun Anda dinonaktifkan oleh Owner toko. Hubungi Owner untuk mengaktifkan kembali.</p>
            )}
            {setupProblem && (
              <p role="alert" className="mt-4 rounded-lg bg-warning-soft p-3 text-xs text-warning">{setupProblem}</p>
            )}
            <LoginForm next={next ?? "/dashboard"} />
            {demo && (
              <p className="mt-4 rounded-lg bg-warning-soft p-3 text-xs text-warning">
                Mode demo: masuk dengan <b>{DEMO_USER.email}</b> / <b>{DEMO_USER.password}</b>. Akun ini otomatis nonaktif setelah akun Owner asli dibuat (halaman Pengguna atau <code>npm run user:add</code>).
              </p>
            )}
          </div>
          <p className="mt-6 text-center text-sm text-muted">
            <Link href="/" className="hover:text-fg">Kembali ke beranda</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
