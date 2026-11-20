import "server-only";
import crypto from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { mailSetupProblem, sendMail } from "../mail";
import type { CodePurpose, EmailContent } from "./email-templates";
import { otpStore } from "./otp-store";
import { authSecret } from "./secret";

/**
 * One-time email codes for self-registration and password reset.
 *
 * - The code is 6 random digits (crypto.randomInt), stored only as an HMAC-SHA256 keyed with AUTH_SECRET
 *   and bound to the email and purpose; the email itself is stored as an HMAC too.
 * - Valid 10 minutes, single use, compared in constant time.
 * - 5 tries per code in total (counted before comparing, with one conditional write, so parallel guesses
 *   cannot exceed it); after that the code is locked and a new one must be requested.
 * - Sending: 60 s cooldown per email, at most 5 codes per email per hour and 20 per IP per hour; trying:
 *   at most 60 tries per IP per hour across all emails.
 * - Enumeration: callers send a different email (not a code) when the address has, or lacks, an account,
 *   but the code is stored and limited exactly the same way, so every response is identical.
 */
export const CODE_TTL_MS = 10 * 60 * 1000;
export const MAX_ATTEMPTS = 5;
export const RESEND_COOLDOWN_MS = 60 * 1000;
export const MAX_SENDS_PER_EMAIL_HOUR = 5;
export const MAX_SENDS_PER_IP_HOUR = 20;
export const MAX_TRIES_PER_IP_HOUR = 60;
const HOUR = 3600 * 1000;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw: string) {
  const email = raw.trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) throw new Error("Format email tidak valid");
  return email;
}

const hmac = (label: string, value: string) => crypto.createHmac("sha256", authSecret()).update(`${label}\n${value}`).digest("hex");
export const emailHash = (email: string) => hmac("email", email);
export const codeHash = (purpose: CodePurpose, email: string, code: string) => hmac(`code\n${purpose}\n${email}`, code);
const ipBucket = (kind: "send" | "try", ip: string) => `${kind}:ip:${hmac("ip", ip || "unknown")}`;

export function generateCode() {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
}

function safeEqualHex(a: string, b: string) {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

const minutesLeft = (ms: number) => Math.max(1, Math.ceil(ms / 60000));

export type SendOutcome = { ok: true; sentAt: number; devMode: boolean } | { ok: false; error: string; retryAfterS?: number };

/**
 * Store a new code for (purpose, email) and email it. `compose` gets the code and returns the email to
 * send: the code email, or the "account exists" / "no account" email that does not contain it.
 */
export async function requestCode(input: { purpose: CodePurpose; email: string; ip: string; compose: (code: string) => EmailContent; now?: number }): Promise<SendOutcome> {
  const now = input.now ?? Date.now();
  const problem = mailSetupProblem();
  if (problem) return { ok: false, error: problem };
  const store = otpStore();
  const eh = emailHash(input.email);
  const emailBucket = `send:email:${eh}`;
  const ipSend = ipBucket("send", input.ip);
  await store.prune(now - 24 * HOUR);

  const cur = await store.get(eh, input.purpose);
  if (cur && now - cur.sentAt < RESEND_COOLDOWN_MS) {
    const s = Math.ceil((RESEND_COOLDOWN_MS - (now - cur.sentAt)) / 1000);
    return { ok: false, error: `Tunggu ${s} detik sebelum meminta kode baru.`, retryAfterS: s };
  }
  if ((await store.countEvents(emailBucket, now - HOUR)) >= MAX_SENDS_PER_EMAIL_HOUR) {
    return { ok: false, error: `Terlalu banyak permintaan kode untuk email ini. Coba lagi dalam ${minutesLeft(HOUR)} menit.`, retryAfterS: HOUR / 1000 };
  }
  if ((await store.countEvents(ipSend, now - HOUR)) >= MAX_SENDS_PER_IP_HOUR) {
    return { ok: false, error: "Terlalu banyak permintaan kode dari jaringan ini. Coba lagi nanti.", retryAfterS: HOUR / 1000 };
  }

  const code = generateCode();
  const issued = await store.issue(eh, input.purpose, { codeHash: codeHash(input.purpose, input.email, code), expiresAt: now + CODE_TTL_MS, sentAt: now }, now - RESEND_COOLDOWN_MS);
  if (!issued) return { ok: false, error: "Tunggu sebentar sebelum meminta kode baru.", retryAfterS: RESEND_COOLDOWN_MS / 1000 };
  await store.addEvents([emailBucket, ipSend], now);

  const mail = input.compose(code);
  try {
    const r = await sendMail({ to: input.email, ...mail, idempotencyKey: `otp-${input.purpose}-${eh.slice(0, 32)}-${now}` });
    return { ok: true, sentAt: now, devMode: !r.delivered };
  } catch (e) {
    // Nothing was delivered: drop the code so the user can ask again at once (the send still counts).
    await store.remove(eh, input.purpose);
    return { ok: false, error: (e as Error).message };
  }
}

export type VerifyOutcome = { ok: true } | { ok: false; error: string; locked?: boolean };

const WRONG_OR_EXPIRED = "Kode salah atau sudah kedaluwarsa. Minta kode baru.";

/** Check a code. Every try counts (max 5 per code); a correct code is used up at once. */
export async function verifyCode(input: { purpose: CodePurpose; email: string; code: string; ip: string; now?: number }): Promise<VerifyOutcome> {
  const now = input.now ?? Date.now();
  const code = input.code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { ok: false, error: "Kode harus 6 digit angka." };
  const store = otpStore();
  const ipTry = ipBucket("try", input.ip);
  if ((await store.countEvents(ipTry, now - HOUR)) >= MAX_TRIES_PER_IP_HOUR) return { ok: false, error: "Terlalu banyak percobaan dari jaringan ini. Coba lagi nanti." };
  await store.addEvents([ipTry], now);

  const eh = emailHash(input.email);
  const row = await store.attempt(eh, input.purpose, now, MAX_ATTEMPTS);
  if (!row) {
    const cur = await store.get(eh, input.purpose);
    if (cur && cur.consumedAt === null && cur.expiresAt > now && cur.attempts >= MAX_ATTEMPTS) return { ok: false, error: "Terlalu banyak percobaan salah. Kode ini terkunci, minta kode baru.", locked: true };
    return { ok: false, error: WRONG_OR_EXPIRED };
  }
  if (!safeEqualHex(row.codeHash, codeHash(input.purpose, input.email, code))) {
    const left = MAX_ATTEMPTS - row.attempts;
    return left <= 0 ? { ok: false, error: "Kode salah. Kode ini sekarang terkunci, minta kode baru.", locked: true } : { ok: false, error: `Kode salah. Sisa ${left} percobaan.` };
  }
  if (!(await store.consume(eh, input.purpose, row.codeHash, now))) return { ok: false, error: WRONG_OR_EXPIRED };
  return { ok: true };
}

// ---- Signed cookies of the flow ------------------------------------------------

/** Which email is waiting for a code (lets the verify page show it and the resend timer without a query string). */
export const PENDING_COOKIE = "otp_pending";
/** Proof that the email was verified: allows the last step (set up the account / set a new password). */
export const TICKET_COOKIE = "otp_ticket";
export const FLOW_COOKIE_MAX_AGE_S = 30 * 60;

type FlowToken = { purpose: CodePurpose; email: string; sentAt?: number; pw?: string };

export async function signFlowToken(typ: "otp-pending" | "otp-ticket", t: FlowToken) {
  return new SignJWT({ typ, purpose: t.purpose, email: t.email, ...(t.sentAt ? { sentAt: t.sentAt } : {}), ...(t.pw ? { pw: t.pw } : {}) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${typ === "otp-ticket" ? 15 * 60 : FLOW_COOKIE_MAX_AGE_S}s`)
    .sign(authSecret());
}

export async function readFlowToken(typ: "otp-pending" | "otp-ticket", token: string | undefined, purpose: CodePurpose): Promise<FlowToken | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, authSecret(), { algorithms: ["HS256"] });
    if (payload.typ !== typ || payload.purpose !== purpose || typeof payload.email !== "string") return null;
    return { purpose, email: payload.email, sentAt: typeof payload.sentAt === "number" ? payload.sentAt : undefined, pw: typeof payload.pw === "string" ? payload.pw : undefined };
  } catch {
    return null;
  }
}

/** "a***@toko.id": shown on the verify step. */
export function maskEmail(email: string) {
  const [user, domain] = email.split("@");
  if (!domain) return email;
  return `${user.slice(0, Math.min(2, user.length))}${"•".repeat(Math.max(1, Math.min(5, user.length - 2)))}@${domain}`;
}
