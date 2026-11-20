"use client";

import { useActionState, useEffect, useState } from "react";
import { completeRegistrationAction, requestCodeAction, resendCodeAction, resetPasswordAction, verifyCodeAction, type FlowState } from "@/app/signup-actions";

type Purpose = "register" | "reset";

function ErrorBox({ text }: { text?: string }) {
  return text ? <p role="alert" className="rounded-md bg-danger-soft p-3 text-sm text-danger">{text}</p> : null;
}

function Submit({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <button type="submit" disabled={pending} className="btn-primary min-h-11! w-full disabled:opacity-60">
      {pending ? "Memproses…" : children}
    </button>
  );
}

/** Step 1: the email address. */
export function EmailForm({ purpose, defaultEmail }: { purpose: Purpose; defaultEmail?: string }) {
  const [state, action, pending] = useActionState<FlowState, FormData>(requestCodeAction, null);
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="purpose" value={purpose} />
      <div>
        <label htmlFor="email" className="label">Email</label>
        <input id="email" name="email" type="email" inputMode="email" autoComplete="email" required maxLength={254} defaultValue={state?.email ?? defaultEmail} className="input w-full" aria-describedby="email-hint" />
        <p id="email-hint" className="hint">Kami kirim kode 6 digit ke email ini. Kode berlaku 10 menit.</p>
      </div>
      <ErrorBox text={state?.error} />
      <Submit pending={pending}>Kirim kode</Submit>
    </form>
  );
}

const COOLDOWN_S = 60;

function useCountdown(sentAt: number | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return sentAt ? Math.max(0, COOLDOWN_S - Math.floor((now - sentAt) / 1000)) : 0;
}

/** Step 2: the 6-digit code, with "Kirim ulang kode" after a 60-second countdown. */
export function CodeForm({ purpose, sentAt }: { purpose: Purpose; sentAt?: number }) {
  const [state, action, pending] = useActionState<FlowState, FormData>(verifyCodeAction, null);
  const [resend, resendAction, resending] = useActionState<FlowState, FormData>(resendCodeAction, null);
  const lastSent = resend?.sentAt ?? sentAt;
  const wait = useCountdown(lastSent);
  const [code, setCode] = useState("");
  const error = state?.error;
  return (
    <div className="mt-6 space-y-4">
      <form action={action} className="space-y-4">
        <input type="hidden" name="purpose" value={purpose} />
        <div>
          <label htmlFor="code" className="label">Kode verifikasi</label>
          <input
            id="code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            aria-invalid={!!error}
            aria-describedby={error ? "code-error" : "code-hint"}
            className="input code w-full text-center text-[26px]! tracking-[0.45em] tabular-nums"
            placeholder="••••••"
          />
          <p id="code-hint" className="hint">6 digit angka dari email kami. Periksa juga folder Spam atau Promosi.</p>
        </div>
        {error && <p id="code-error" role="alert" className="rounded-md bg-danger-soft p-3 text-sm text-danger">{error}</p>}
        <Submit pending={pending}>Verifikasi</Submit>
      </form>
      <form action={resendAction} className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-sm">
        <input type="hidden" name="purpose" value={purpose} />
        <span className="text-muted" aria-live="polite">
          {wait > 0 ? `Kirim ulang tersedia dalam ${wait} detik` : "Belum menerima kode?"}
        </span>
        <button type="submit" disabled={wait > 0 || resending} className="btn btn-sm disabled:opacity-60">
          {resending ? "Mengirim…" : "Kirim ulang kode"}
        </button>
      </form>
      {resend?.message && <p role="status" className="rounded-md bg-success-soft p-3 text-sm text-success">{resend.message}</p>}
      <ErrorBox text={resend?.error} />
    </div>
  );
}

function PasswordFields() {
  return (
    <>
      <div>
        <label htmlFor="password" className="label">Password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={200} className="input w-full" aria-describedby="password-hint" />
        <p id="password-hint" className="hint">Minimal 10 karakter. Pakai password yang tidak dipakai di tempat lain.</p>
      </div>
      <div>
        <label htmlFor="confirm" className="label">Ulangi password</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={10} maxLength={200} className="input w-full" />
      </div>
    </>
  );
}

/** Step 3 of registration: Owner name, business name, password. */
export function RegisterForm() {
  const [state, action, pending] = useActionState<FlowState, FormData>(completeRegistrationAction, null);
  return (
    <form action={action} className="mt-6 space-y-4">
      <div>
        <label htmlFor="name" className="label">Nama Anda</label>
        <input id="name" name="name" type="text" autoComplete="name" required minLength={2} maxLength={80} className="input w-full" />
      </div>
      <div>
        <label htmlFor="business" className="label">Nama bisnis</label>
        <input id="business" name="business" type="text" autoComplete="organization" required minLength={2} maxLength={80} className="input w-full" aria-describedby="business-hint" />
        <p id="business-hint" className="hint">Tampil di dashboard dan di invoice pesanan manual. Bisa diganti nanti di Pengaturan.</p>
      </div>
      <PasswordFields />
      <ErrorBox text={state?.error} />
      <Submit pending={pending}>Buat akun dan masuk</Submit>
    </form>
  );
}

/** Step 3 of password reset. */
export function NewPasswordForm() {
  const [state, action, pending] = useActionState<FlowState, FormData>(resetPasswordAction, null);
  return (
    <form action={action} className="mt-6 space-y-4">
      <PasswordFields />
      <ErrorBox text={state?.error} />
      <Submit pending={pending}>Simpan password baru</Submit>
    </form>
  );
}
