/**
 * Drack Omni transactional emails: HTML (table layout, inline styles, no remote images, so they render in
 * Gmail, Outlook and phone clients) plus a plain-text part. Colours follow the brand: navy #17357a,
 * blue #1e4fc2, text #0f1d33 on the soft base #ecf0f7.
 */
export type EmailContent = { subject: string; html: string; text: string };
export type CodePurpose = "register" | "reset";

const NAVY = "#17357a";
const BLUE = "#1e4fc2";
const FG = "#0f1d33";
const MUTED = "#46526a";
const BASE = "#ecf0f7";
const FONT = "'Titillium Web','Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function layout(opts: { preheader: string; heading: string; body: string }) {
  return `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(opts.heading)}</title></head>
<body style="margin:0;padding:0;background:${BASE};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(opts.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BASE};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
<tr><td style="background:${NAVY};background-image:linear-gradient(135deg,${NAVY},${BLUE});border-radius:20px 20px 0 0;padding:22px 28px;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="width:34px;height:34px;background:#ffffff;border-radius:10px;text-align:center;vertical-align:middle;font:700 18px ${FONT};color:${NAVY};">D</td>
<td style="padding-left:12px;font:700 19px ${FONT};color:#ffffff;letter-spacing:-0.01em;">Drack Omni</td>
</tr></table>
</td></tr>
<tr><td style="background:#ffffff;border-radius:0 0 20px 20px;padding:28px;font:400 15px/1.6 ${FONT};color:${FG};">
<h1 style="margin:0 0 12px;font:700 22px/1.25 ${FONT};color:${FG};">${esc(opts.heading)}</h1>
${opts.body}
</td></tr>
<tr><td style="padding:18px 8px;font:400 12px/1.5 ${FONT};color:${MUTED};text-align:center;">
Drack Omni · back-office untuk seller Shopee, TikTok Shop dan Tokopedia<br>PT Drack Things Indonesia
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

const p = (html: string) => `<p style="margin:0 0 14px;">${html}</p>`;
const small = (html: string) => `<p style="margin:16px 0 0;font-size:13px;color:${MUTED};">${html}</p>`;
const button = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 14px;"><tr><td style="background:${BLUE};border-radius:12px;"><a href="${esc(href)}" style="display:inline-block;padding:12px 22px;font:600 15px ${FONT};color:#ffffff;text-decoration:none;">${esc(label)}</a></td></tr></table>`;

const PURPOSE_TEXT: Record<CodePurpose, { heading: string; lead: string }> = {
  register: { heading: "Kode verifikasi pendaftaran", lead: "Masukkan kode ini di halaman pendaftaran Drack Omni untuk melanjutkan membuat akun bisnis Anda." },
  reset: { heading: "Kode untuk mengganti password", lead: "Masukkan kode ini di halaman Lupa password untuk membuat password baru." },
};

/** The 6-digit code email. Subject: "<code> adalah kode verifikasi Drack Omni Anda". */
export function codeEmail(code: string, purpose: CodePurpose, minutes: number): EmailContent {
  const t = PURPOSE_TEXT[purpose];
  const subject = `${code} adalah kode verifikasi Drack Omni Anda`;
  const html = layout({
    preheader: `Kode Anda: ${code}. Berlaku ${minutes} menit.`,
    heading: t.heading,
    body:
      p(esc(t.lead)) +
      `<div style="margin:18px 0;padding:16px;background:${BASE};border-radius:14px;text-align:center;font:700 34px/1 'Atkinson Hyperlegible Mono',Consolas,'Courier New',monospace;letter-spacing:0.3em;color:${NAVY};">${esc(code)}</div>` +
      p(`Kode berlaku <b>${minutes} menit</b> dan hanya bisa dipakai sekali. Jangan berikan kode ini kepada siapa pun, termasuk yang mengaku dari Drack Omni.`) +
      small("Tidak merasa meminta kode ini? Abaikan email ini; tidak ada yang berubah pada akun Anda."),
  });
  const text = `${t.heading}\n\n${t.lead}\n\nKode: ${code}\n\nBerlaku ${minutes} menit dan hanya bisa dipakai sekali. Jangan berikan kode ini kepada siapa pun.\n\nTidak merasa meminta kode ini? Abaikan email ini.\n\nDrack Omni`;
  return { subject, html, text };
}

/** Sent instead of a code when someone tries to register an email that already has an account. */
export function accountExistsEmail(appUrl: string): EmailContent {
  const login = `${appUrl}/login`;
  const reset = `${appUrl}/lupa-password`;
  const subject = "Email ini sudah terdaftar di Drack Omni";
  const html = layout({
    preheader: "Seseorang mencoba mendaftar dengan email Anda.",
    heading: "Email Anda sudah punya akun",
    body:
      p("Ada permintaan pendaftaran Drack Omni dengan email ini, tetapi email ini sudah terdaftar. Tidak ada akun baru yang dibuat.") +
      p("Silakan masuk dengan akun yang sudah ada:") +
      button(login, "Masuk ke Drack Omni") +
      p(`Lupa password? Buat password baru di <a href="${esc(reset)}" style="color:${BLUE};">${esc(reset)}</a>.`) +
      small("Tidak merasa mendaftar? Abaikan email ini; akun Anda tetap aman."),
  });
  const text = `Email Anda sudah punya akun\n\nAda permintaan pendaftaran Drack Omni dengan email ini, tetapi email ini sudah terdaftar. Tidak ada akun baru yang dibuat.\n\nMasuk: ${login}\nLupa password: ${reset}\n\nTidak merasa mendaftar? Abaikan email ini.\n\nDrack Omni`;
  return { subject, html, text };
}

/** Sent instead of a reset code when the email has no account whose password can be reset here. */
export function noAccountEmail(appUrl: string): EmailContent {
  const register = `${appUrl}/daftar`;
  const subject = "Permintaan ganti password Drack Omni";
  const html = layout({
    preheader: "Tidak ada akun yang bisa direset dengan email ini.",
    heading: "Tidak ada akun untuk direset",
    body:
      p("Ada permintaan ganti password Drack Omni untuk email ini, tetapi tidak ada akun dengan email ini yang passwordnya bisa diganti lewat email.") +
      p("Belum punya akun? Daftarkan bisnis Anda:") +
      button(register, "Daftar Drack Omni") +
      p("Kalau akun Anda dibuat oleh Owner toko, minta Owner memeriksa akun Anda di halaman Pengguna. Password Owner utama yang diatur lewat pengaturan server diganti di pengaturan server itu.") +
      small("Tidak merasa meminta ini? Abaikan email ini."),
  });
  const text = `Tidak ada akun untuk direset\n\nAda permintaan ganti password Drack Omni untuk email ini, tetapi tidak ada akun dengan email ini yang passwordnya bisa diganti lewat email.\n\nDaftar: ${register}\n\nKalau akun Anda dibuat oleh Owner toko, minta Owner memeriksa akun Anda di halaman Pengguna.\n\nDrack Omni`;
  return { subject, html, text };
}
