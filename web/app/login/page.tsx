import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { demoLoginEnabled, DEMO_USER, loginSetupProblem } from "@/lib/auth/users";
import { loadSnapshot } from "@/lib/store/snapshot";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk | Drack Omni" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reason?: string; reset?: string }> }) {
  const { next, reason, reset } = await searchParams;
  await loadSnapshot(["users"]);
  const setupProblem = loginSetupProblem();
  const demo = !setupProblem && demoLoginEnabled();
  return (
    <AuthShell
      tab="login"
      title="Masuk ke dashboard"
      subtitle="Gunakan akun Drack Omni Anda, atau akun yang dibuat oleh Owner toko Anda."
    >
      {reason === "nonaktif" && (
        <p role="alert" className="mt-4 rounded-md bg-danger-soft p-3 text-sm text-danger">Akun Anda dinonaktifkan oleh Owner toko. Hubungi Owner untuk mengaktifkan kembali.</p>
      )}
      {reset === "1" && (
        <p role="status" className="mt-4 rounded-md bg-success-soft p-3 text-sm text-success">Password sudah diganti. Silakan masuk dengan password baru.</p>
      )}
      {setupProblem && (
        <p role="alert" className="mt-4 rounded-md bg-warning-soft p-3 text-sm text-warning">{setupProblem}</p>
      )}
      <LoginForm next={next ?? "/dashboard"} />
      <p className="mt-4 border-t border-border pt-4 text-sm text-muted">
        Belum punya akun?{" "}
        <Link href="/daftar" className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline md:min-h-9">Daftar</Link>
      </p>
      {demo && (
        <p className="mt-4 rounded-md bg-warning-soft p-3 text-xs text-warning">
          Mode demo: masuk dengan <b>{DEMO_USER.email}</b> / <b>{DEMO_USER.password}</b>. Akun ini memakai data contoh tersendiri dan otomatis nonaktif setelah akun Owner asli dibuat (halaman Pengguna atau <code>npm run user:add</code>).
        </p>
      )}
    </AuthShell>
  );
}
