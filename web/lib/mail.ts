import "server-only";

/**
 * Transactional email through Resend (https://resend.com/docs/api-reference/emails/send-email).
 * Secrets: RESEND_API_KEY; sender: MAIL_FROM, e.g. "Drack Omni <noreply@drack.online>" (the domain
 * must be verified in Resend).
 *
 * Without RESEND_API_KEY: in production sending fails with a clear message; in development and tests
 * the message is written to the server console instead (the only place a code is ever logged), and
 * the caller shows a development notice.
 */
export type Mail = { to: string; subject: string; html: string; text: string; idempotencyKey: string };
export type MailResult = { delivered: true } | { delivered: false; devLog: true };

const RESEND_URL = "https://api.resend.com/emails";
const isProduction = () => process.env.NODE_ENV === "production";

/** Why email cannot be sent in production, or null when it can (or when this is development). */
export function mailSetupProblem(): string | null {
  if (!process.env.RESEND_API_KEY) return isProduction() ? "Pengiriman email belum dikonfigurasi (secret RESEND_API_KEY belum diisi). Hubungi admin Drack Omni." : null;
  if (!process.env.MAIL_FROM) return "Alamat pengirim email belum dikonfigurasi (MAIL_FROM). Hubungi admin Drack Omni.";
  return null;
}

/** True when emails go to the server console instead of Resend (development without a key). */
export const mailDevMode = () => !process.env.RESEND_API_KEY && !isProduction();

export async function sendMail(mail: Mail): Promise<MailResult> {
  const problem = mailSetupProblem();
  if (problem) throw new Error(problem);
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    // Development only (production threw above). Never reached with NODE_ENV=production.
    console.info(`[mail:dev] Email tidak dikirim (RESEND_API_KEY kosong).\n  Kepada: ${mail.to}\n  Subjek: ${mail.subject}\n${mail.text.replace(/^/gm, "  | ")}`);
    return { delivered: false, devLog: true };
  }
  let res: Response;
  try {
    res = await fetch(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": mail.idempotencyKey },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    console.error("[mail] Resend tidak bisa dihubungi:", (e as Error).message);
    throw new Error("Email gagal dikirim. Coba lagi sebentar lagi.");
  }
  if (!res.ok) {
    // The body names the problem (unverified domain, bad key); it never contains the message itself.
    console.error(`[mail] Resend menolak email: HTTP ${res.status} ${(await res.text().catch(() => "")).slice(0, 300)}`);
    throw new Error("Email gagal dikirim. Coba lagi sebentar lagi.");
  }
  return { delivered: true };
}
