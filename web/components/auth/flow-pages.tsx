import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell, StepLabel } from "@/components/auth/auth-shell";
import { CodeForm, EmailForm, NewPasswordForm, RegisterForm } from "@/components/auth/flow-forms";
import type { CodePurpose } from "@/lib/auth/email-templates";
import { maskEmail, PENDING_COOKIE, readFlowToken, TICKET_COOKIE } from "@/lib/auth/otp";
import { mailDevMode } from "@/lib/mail";

// Server pages of the two email-code flows: /daftar(/verifikasi|/lengkapi) and /lupa-password(/verifikasi|/baru).

const START: Record<CodePurpose, string> = { register: "/daftar", reset: "/lupa-password" };

function LoginLink({ text }: { text: string }) {
  return (
    <p className="mt-4 border-t border-border pt-4 text-sm text-muted">
      {text}{" "}
      <Link href="/login" className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline md:min-h-9">Masuk</Link>
    </p>
  );
}

export function RegisterStart() {
  return (
    <AuthShell tab="register" eyebrow={<StepLabel step={1} total={3} label="Email" />} title="Daftar Drack Omni" subtitle="Buat akun bisnis baru. Data toko, produk dan pesanan Anda terpisah dari bisnis lain.">
      <EmailForm purpose="register" />
      <LoginLink text="Sudah punya akun?" />
    </AuthShell>
  );
}

export function ResetStart() {
  return (
    <AuthShell eyebrow={<StepLabel step={1} total={3} label="Email" />} title="Lupa password" subtitle="Masukkan email akun Anda. Kami kirim kode untuk membuat password baru.">
      <EmailForm purpose="reset" />
      <LoginLink text="Ingat password Anda?" />
    </AuthShell>
  );
}

export async function VerifyStep({ purpose }: { purpose: CodePurpose }) {
  const pending = await readFlowToken("otp-pending", (await cookies()).get(PENDING_COOKIE)?.value, purpose);
  if (!pending) redirect(START[purpose]);
  return (
    <AuthShell
      eyebrow={<StepLabel step={2} total={3} label="Verifikasi email" />}
      title="Masukkan kode"
      subtitle={
        <>
          Kami mengirim email ke <b className="text-fg">{maskEmail(pending.email)}</b>. Masukkan kode 6 digit dari email itu.{" "}
          <Link href={START[purpose]} className="text-primary hover:underline">Ganti email</Link>
        </>
      }
    >
      {mailDevMode() && (
        <p className="mt-4 rounded-md bg-warning-soft p-3 text-xs text-warning">
          Mode pengembangan: email tidak dikirim karena <code>RESEND_API_KEY</code> kosong. Isi email (termasuk kodenya) ada di log server.
        </p>
      )}
      <CodeForm purpose={purpose} sentAt={pending.sentAt} />
    </AuthShell>
  );
}

export async function RegisterFinish() {
  const ticket = await readFlowToken("otp-ticket", (await cookies()).get(TICKET_COOKIE)?.value, "register");
  if (!ticket) redirect(START.register);
  return (
    <AuthShell eyebrow={<StepLabel step={3} total={3} label="Data bisnis" />} title="Lengkapi akun" subtitle={<>Email <b className="text-fg">{ticket.email}</b> terverifikasi. Anda menjadi Owner bisnis ini.</>}>
      <RegisterForm />
    </AuthShell>
  );
}

export async function ResetFinish() {
  const ticket = await readFlowToken("otp-ticket", (await cookies()).get(TICKET_COOKIE)?.value, "reset");
  if (!ticket) redirect(START.reset);
  return (
    <AuthShell eyebrow={<StepLabel step={3} total={3} label="Password baru" />} title="Buat password baru" subtitle={<>Untuk akun <b className="text-fg">{ticket.email}</b>.</>}>
      <NewPasswordForm />
    </AuthShell>
  );
}
