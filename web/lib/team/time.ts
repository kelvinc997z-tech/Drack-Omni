// Wall-clock helpers for Asia/Jakarta (UTC+7, no daylight saving), pure arithmetic so they behave the
// same on a UTC server, in tests and on Cloudflare.

const OFFSET_MS = 7 * 3600 * 1000;
const DAY_MS = 86400 * 1000;

/** YYYY-MM-DD in Jakarta. */
export function jktDate(at: string | number | Date): string {
  return new Date(new Date(at).getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** Minutes since Jakarta midnight (0–1439). */
export function jktMinutes(at: string | number | Date): number {
  const d = new Date(new Date(at).getTime() + OFFSET_MS);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

/** "HH:MM" in Jakarta. */
export function jktTime(at: string | number | Date): string {
  return new Date(new Date(at).getTime() + OFFSET_MS).toISOString().slice(11, 16);
}

export function isHhmm(v: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
}

export function hhmmToMinutes(v: string) {
  if (!isHhmm(v)) throw new Error(`Jam "${v}" tidak valid (pakai format JJ:MM)`);
  return Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
}

export function isDateKey(v: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
}

/** ISO instant of a Jakarta date + "HH:MM", optionally a number of days later (overnight shifts). */
export function jktInstant(date: string, hhmm: string, plusDays = 0): string {
  if (!isDateKey(date)) throw new Error("Tanggal tidak valid");
  const ms = Date.parse(`${date}T00:00:00Z`) + plusDays * DAY_MS + hhmmToMinutes(hhmm) * 60000 - OFFSET_MS;
  return new Date(ms).toISOString();
}

export function isPeriod(v: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
}

export function daysInPeriod(period: string) {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function periodBounds(period: string) {
  if (!isPeriod(period)) throw new Error("Periode tidak valid (YYYY-MM)");
  return { start: `${period}-01`, end: `${period}-${String(daysInPeriod(period)).padStart(2, "0")}`, days: daysInPeriod(period) };
}

/** Whole days from a to b inclusive (YYYY-MM-DD). */
export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS) + 1;
}

export function prevPeriod(period: string) {
  const [y, m] = period.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
export function periodLabel(period: string) {
  const [y, m] = period.split("-").map(Number);
  return `${MONTHS[m - 1] ?? "?"} ${y}`;
}

/** "7 j 30 m" from minutes. */
export function hoursLabel(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (!h) return `${m} m`;
  return m ? `${h} j ${m} m` : `${h} j`;
}
