import type { Metadata } from "next";
import Link from "next/link";
import { demoLoginEnabled, DEMO_USER } from "@/lib/auth/users";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk | Drack Omni" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const demo = demoLoginEnabled();
  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-4 py-12">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 flex items-center justify-center gap-2.5 text-[15px] font-semibold">
          <span aria-hidden className="grid size-8 place-items-center rounded-md bg-primary text-sm font-bold text-on-primary">D</span>
          Drack Omni
        </Link>
        <div className="card p-6">
          <h1 className="text-xl font-bold">Masuk ke dashboard</h1>
          <p className="mt-1 text-sm text-muted">Kelola pesanan dan stok Shopee, TikTok Shop & Tokopedia.</p>
          <LoginForm next={next ?? "/dashboard"} />
          {demo && (
            <p className="mt-4 rounded-md bg-warning-soft p-3 text-xs text-warning">
              Mode demo: masuk dengan <b>{DEMO_USER.email}</b> / <b>{DEMO_USER.password}</b>. Akun ini otomatis nonaktif setelah akun asli dibuat dengan <code>npm run user:add</code>.
            </p>
          )}
        </div>
        <p className="mt-6 text-center text-sm text-muted">
          <Link href="/" className="hover:text-fg">Kembali ke beranda</Link>
        </p>
      </div>
    </main>
  );
}
