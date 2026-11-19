import type { Metadata } from "next";
import { LogoMark } from "@/components/logo";
import Link from "next/link";
import { demoLoginEnabled, DEMO_USER, loginSetupProblem } from "@/lib/auth/users";
import { loadSnapshot } from "@/lib/store/snapshot";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk | Drack Omni" };

const POINTS = [
  "Pesanan Shopee, TikTok Shop dan Tokopedia dalam satu antrean",
  "Stok per SKU dijumlah dari semua gudang, lalu dikirim ke setiap listing",
  "Atur pengiriman, cetak label dan picking list untuk banyak pesanan sekaligus",
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reason?: string }> }) {
  const { next, reason } = await searchParams;
  await loadSnapshot(["users"]);
  const setupProblem = loginSetupProblem();
  const demo = !setupProblem && demoLoginEnabled();
  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section aria-hidden className="accent-gradient hidden flex-col justify-between p-10 text-white lg:flex xl:p-14">
        <p className="flex items-center gap-3 font-serif text-xl font-semibold tracking-tight"><span className="rounded-[12px] ring-1 ring-white/30"><LogoMark size={40} /></span>Drack Omni</p>
        <div>
          <p className="max-w-md font-serif text-[32px] leading-[1.2] font-semibold tracking-[-0.01em]">Back-office untuk seller Shopee, TikTok Shop dan Tokopedia.</p>
          <ul className="mt-8 max-w-md divide-y divide-white/20 border-y border-white/20">
            {POINTS.map((text) => (
              <li key={text} className="py-3 text-[15px] text-[#dbe6ff]">
                {text}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex items-center gap-5 text-[14px] text-[#dbe6ff]">
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px] bg-ch-shopee" />Shopee</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px] bg-white" />TikTok Shop</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px] bg-ch-tokopedia" />Tokopedia</span>
        </div>
      </section>

      <div className="grid place-items-center px-4 py-12">
        <div className="w-full max-w-[440px]">
          <Link href="/" className="mb-8 flex items-center gap-2.5 font-serif text-xl font-semibold tracking-tight lg:hidden">
            <LogoMark size={36} />
            Drack Omni
          </Link>
          <div className="tile p-6 md:p-8">
            <h1 className="font-serif text-[30px] leading-[1.1] font-bold tracking-[-0.015em]">Masuk ke dashboard</h1>
            <p className="mt-1.5 text-sm text-muted">Gunakan akun Drack Omni yang dibuat oleh Owner toko Anda.</p>
            {reason === "nonaktif" && (
              <p role="alert" className="mt-4 rounded-md bg-danger-soft p-3 text-sm text-danger">Akun Anda dinonaktifkan oleh Owner toko. Hubungi Owner untuk mengaktifkan kembali.</p>
            )}
            {setupProblem && (
              <p role="alert" className="mt-4 rounded-md bg-warning-soft p-3 text-sm text-warning">{setupProblem}</p>
            )}
            <LoginForm next={next ?? "/dashboard"} />
            {demo && (
              <p className="mt-4 rounded-md bg-warning-soft p-3 text-xs text-warning">
                Mode demo: masuk dengan <b>{DEMO_USER.email}</b> / <b>{DEMO_USER.password}</b>. Akun ini otomatis nonaktif setelah akun Owner asli dibuat (halaman Pengguna atau <code>npm run user:add</code>).
              </p>
            )}
          </div>
          <p className="mt-4 px-1 text-sm text-muted">
            <Link href="/" className="inline-flex min-h-11 items-center hover:text-fg hover:underline">Kembali ke beranda</Link>
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 px-1 text-xs text-muted">
            <span>© {new Date().getFullYear()} PT Drack Things Indonesia</span>
            <Link href="/kebijakan-privasi" className="inline-flex min-h-11 items-center hover:text-fg hover:underline">Kebijakan Privasi</Link>
            <Link href="/syarat-layanan" className="inline-flex min-h-11 items-center hover:text-fg hover:underline">Syarat Layanan</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
