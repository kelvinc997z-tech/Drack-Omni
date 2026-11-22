import type { Supplier } from "../types";

// Supplier profile validation (pure): Indonesian phone numbers, NPWP, payment terms.

/**
 * Indonesian phone number in international digits ("62812..."), or null when empty.
 * Accepts 0812-2201-4410, +62 812 2201 4410, 62812..., (021) 555-0192 and 812... (no prefix).
 * Mobile numbers are 08 + 8 to 11 digits; landlines 0 + area code (2 to 7) + 6 to 10 digits.
 */
export function normalizePhone(raw: string, { mobile = false } = {}): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (!/^[+\d\s().-]+$/.test(s)) return invalid();
  let d = s.replace(/\D/g, "");
  if (s.startsWith("+") && !d.startsWith("62")) return invalid();
  if (d.startsWith("62")) d = `0${d.slice(2)}`;
  else if (d.startsWith("8")) d = `0${d}`;
  const isMobile = /^08[1-9]\d{7,10}$/.test(d);
  const isLandline = /^0[2-7]\d{7,11}$/.test(d);
  if (!(isMobile || (!mobile && isLandline))) return invalid();
  return `62${d.slice(1)}`;
  function invalid(): never {
    throw new Error(mobile ? "Nomor WhatsApp harus nomor HP Indonesia, mis. 0812-3456-7890" : "Nomor telepon tidak valid, mis. 0812-3456-7890 atau (021) 555-0192");
  }
}

/** NPWP digits (15 old format, 16 since 2024 / NIK), or "" when empty. */
export function normalizeNpwp(raw: string) {
  const s = raw.trim();
  if (!s) return "";
  if (!/^[\d\s.-]+$/.test(s)) throw new Error("NPWP hanya berisi angka, titik, dan tanda minus");
  const d = s.replace(/\D/g, "");
  if (d.length !== 15 && d.length !== 16) throw new Error("NPWP harus 15 atau 16 digit");
  return d;
}

/** 99.999.999.9-999.999 for 15 digits; 16 digits in groups of four. */
export function formatNpwp(d: string) {
  if (d.length === 15) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}.${d.slice(8, 9)}-${d.slice(9, 12)}.${d.slice(12)}`;
  return d.replace(/(\d{4})(?=\d)/g, "$1 ");
}

export const EMAIL_RE = /^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/;

export function validateEmail(raw: string) {
  const s = raw.trim();
  if (s && (!EMAIL_RE.test(s) || s.length > 120)) throw new Error("Email tidak valid");
  return s;
}

export function termsLabel(days: number | undefined) {
  return !days ? "Tunai" : `Tempo ${days} hari`;
}

/** wa.me number of a supplier: the WhatsApp field, else the phone if it is a mobile number. */
export function waNumberOf(s: Pick<Supplier, "whatsapp" | "phone">): string | null {
  for (const v of [s.whatsapp, s.phone]) {
    if (!v) continue;
    try {
      const n = normalizePhone(v, { mobile: true });
      if (n) return n;
    } catch {
      // not a mobile number: try the next field
    }
  }
  return null;
}
