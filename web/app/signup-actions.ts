"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { FLOW_COOKIE_MAX_AGE_S, normalizeEmail, PENDING_COOKIE, readFlowToken, signFlowToken, TICKET_COOKIE, verifyCode } from "@/lib/auth/otp";
import type { CodePurpose } from "@/lib/auth/email-templates";
import { createSession } from "@/lib/auth/session";
import { completeRegistration, resetFingerprint, resetPassword, startRegistration, startReset } from "@/lib/auth/signup";
import { loadSnapshot } from "@/lib/store/snapshot";

// Public actions of /daftar and /lupa-password (no session). Every response is the same whether or not
// the email has an account; the difference is only in which email is sent (lib/auth/signup.ts).

export type FlowState = { error?: string; email?: string; message?: string; sentAt?: number; retryAfterS?: number } | null;

const STEPS: Record<CodePurpose, { verify: string; finish: string; start: string }> = {
  register: { start: "/daftar", verify: "/daftar/verifikasi", finish: "/daftar/lengkapi" },
  reset: { start: "/lupa-password", verify: "/lupa-password/verifikasi", finish: "/lupa-password/baru" },
};

const purposeOf = (f: FormData): CodePurpose => (String(f.get("purpose")) === "reset" ? "reset" : "register");

/** Client IP for the rate limits: Cloudflare's header first, then the proxy chain, then a constant. */
async function clientIp() {
  const h = await headers();
  return h.get("cf-connecting-ip")?.trim() || h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "local";
}

const cookieOpts = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: FLOW_COOKIE_MAX_AGE_S };

async function send(purpose: CodePurpose, email: string) {
  await loadSnapshot(["users", "tenants"]);
  return purpose === "register" ? startRegistration(email, await clientIp()) : startReset(email, await clientIp());
}

/** Step 1: email → code (or the neutral email), then on to the verify step. */
export async function requestCodeAction(_: FlowState, f: FormData): Promise<FlowState> {
  const purpose = purposeOf(f);
  const raw = String(f.get("email") ?? "");
  let email: string;
  try {
    email = normalizeEmail(raw);
  } catch (e) {
    return { error: (e as Error).message, email: raw };
  }
  const r = await send(purpose, email);
  if (!r.ok) return { error: r.error, email, retryAfterS: r.retryAfterS };
  (await cookies()).set(PENDING_COOKIE, await signFlowToken("otp-pending", { purpose, email, sentAt: r.sentAt }), cookieOpts);
  redirect(STEPS[purpose].verify);
}

/** "Kirim ulang kode" on the verify step (same limits as step 1). */
export async function resendCodeAction(_: FlowState, f: FormData): Promise<FlowState> {
  const purpose = purposeOf(f);
  const jar = await cookies();
  const pending = await readFlowToken("otp-pending", jar.get(PENDING_COOKIE)?.value, purpose);
  if (!pending) redirect(STEPS[purpose].start);
  const r = await send(purpose, pending.email);
  if (!r.ok) return { error: r.error, retryAfterS: r.retryAfterS };
  jar.set(PENDING_COOKIE, await signFlowToken("otp-pending", { purpose, email: pending.email, sentAt: r.sentAt }), cookieOpts);
  return { message: "Kode baru sudah dikirim. Kode sebelumnya tidak berlaku lagi.", sentAt: r.sentAt };
}

/** Step 2: the code. A correct code becomes a short-lived signed ticket for the last step. */
export async function verifyCodeAction(_: FlowState, f: FormData): Promise<FlowState> {
  const purpose = purposeOf(f);
  const jar = await cookies();
  const pending = await readFlowToken("otp-pending", jar.get(PENDING_COOKIE)?.value, purpose);
  if (!pending) return { error: "Sesi verifikasi berakhir. Masukkan email Anda lagi." };
  const r = await verifyCode({ purpose, email: pending.email, code: String(f.get("code") ?? ""), ip: await clientIp() });
  if (!r.ok) return { error: r.error };
  let pw: string | undefined;
  if (purpose === "reset") {
    await loadSnapshot(["users", "tenants"]);
    pw = resetFingerprint(pending.email) ?? undefined;
    // Unreachable in practice (no code is ever sent without an account), kept neutral anyway.
    if (!pw) return { error: "Kode salah atau sudah kedaluwarsa. Minta kode baru." };
  }
  jar.set(TICKET_COOKIE, await signFlowToken("otp-ticket", { purpose, email: pending.email, pw }), { ...cookieOpts, maxAge: 15 * 60 });
  jar.delete(PENDING_COOKIE);
  redirect(STEPS[purpose].finish);
}

function passwords(f: FormData) {
  const password = String(f.get("password") ?? "");
  if (password !== String(f.get("confirm") ?? "")) throw new Error("Konfirmasi password tidak sama");
  return password;
}

/** Step 3 of /daftar: the business and its Owner are created, the Owner is signed in. */
export async function completeRegistrationAction(_: FlowState, f: FormData): Promise<FlowState> {
  const jar = await cookies();
  const ticket = await readFlowToken("otp-ticket", jar.get(TICKET_COOKIE)?.value, "register");
  if (!ticket) return { error: "Verifikasi email sudah kedaluwarsa. Mulai lagi dari halaman Daftar." };
  try {
    const { user, tenant } = await completeRegistration({ email: ticket.email, name: String(f.get("name") ?? ""), businessName: String(f.get("business") ?? ""), password: passwords(f) });
    jar.delete(TICKET_COOKIE);
    await createSession({ userId: user.id, email: user.email, name: user.name, role: "owner", tenantId: tenant.id });
  } catch (e) {
    return { error: (e as Error).message };
  }
  redirect("/dashboard?selamat=1");
}

/** Step 3 of /lupa-password. */
export async function resetPasswordAction(_: FlowState, f: FormData): Promise<FlowState> {
  const jar = await cookies();
  const ticket = await readFlowToken("otp-ticket", jar.get(TICKET_COOKIE)?.value, "reset");
  if (!ticket?.pw) return { error: "Verifikasi email sudah kedaluwarsa. Mulai lagi dari halaman Lupa password." };
  try {
    await resetPassword({ email: ticket.email, password: passwords(f), fingerprint: ticket.pw });
    jar.delete(TICKET_COOKIE);
  } catch (e) {
    return { error: (e as Error).message };
  }
  redirect("/login?reset=1");
}
