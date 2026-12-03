import crypto from "node:crypto";
import { authSecret } from "../auth/secret";
import type { KioskState, TeamState } from "./types";

// Kiosk PINs (4–6 digits). A short PIN can be guessed offline from any plain hash, so the stored value
// is scrypt (random salt) over an HMAC keyed with AUTH_SECRET and bound to the tenant and employee: a
// leaked tenant document alone is not enough to test PINs. Online guessing is rate-limited below.

export const PIN_RE = /^\d{4,6}$/;
const SCRYPT = { N: 1 << 14, r: 8, p: 1 } as const;
const KEYLEN = 32;

/** Per employee: this many wrong PINs within the window locks that employee for LOCK_MINUTES. */
export const PIN_MAX_FAILS = 5;
/** Whole tenant: this many wrong PINs within the window locks the kiosk for everyone. */
export const KIOSK_MAX_FAILS = 20;
export const PIN_WINDOW_MINUTES = 15;
export const LOCK_MINUTES = 15;

const MIN = 60 * 1000;

function peppered(pin: string, tenantId: string, employeeId: string) {
  return crypto.createHmac("sha256", authSecret()).update(`kiosk-pin:${tenantId}:${employeeId}:${pin}`).digest();
}

function hashWith(pin: string, tenantId: string, employeeId: string, salt: Buffer) {
  const hash = crypto.scryptSync(peppered(pin, tenantId, employeeId), salt, KEYLEN, SCRYPT);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

const memo = new Map<string, string>();

/** `salt` is for the deterministic demo seed only (memoized); real PINs get a random salt. */
export function hashPin(pin: string, tenantId: string, employeeId: string, salt?: Buffer): string {
  if (!PIN_RE.test(pin)) throw new Error("PIN harus 4 sampai 6 angka");
  if (!salt) return hashWith(pin, tenantId, employeeId, crypto.randomBytes(16));
  const k = `${pin}|${tenantId}|${employeeId}|${salt.toString("hex")}|${Buffer.from(authSecret()).toString("hex")}`;
  let v = memo.get(k);
  if (!v) memo.set(k, (v = hashWith(pin, tenantId, employeeId, salt)));
  return v;
}

export function verifyPin(pin: string, stored: string | undefined, tenantId: string, employeeId: string): boolean {
  if (!stored || !PIN_RE.test(pin)) return false;
  const [alg, saltHex, hashHex] = stored.split("$");
  if (alg !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(peppered(pin, tenantId, employeeId), Buffer.from(saltHex, "hex"), expected.length, SCRYPT);
  return expected.length === actual.length && crypto.timingSafeEqual(actual, expected);
}

/** Refuse PINs anyone would try first. */
export function assertPinStrength(pin: string) {
  if (!PIN_RE.test(pin)) throw new Error("PIN harus 4 sampai 6 angka");
  if (/^(\d)\1+$/.test(pin)) throw new Error("PIN tidak boleh angka yang sama semua");
  if ("01234567890".includes(pin) || "09876543210".includes(pin)) throw new Error("PIN tidak boleh angka berurutan");
}

function kiosk(team: TeamState): KioskState {
  const k = (team.kiosk ??= { fails: {}, recent: [] });
  k.fails ??= {};
  k.recent ??= [];
  return k;
}

/** When the kiosk or this employee is locked, the time it opens again (ISO); otherwise null. */
export function lockedUntil(team: TeamState, employeeId: string, now: number): string | null {
  const k = team.kiosk;
  if (!k) return null;
  const recent = (k.recent ?? []).filter((t) => Date.parse(t) > now - PIN_WINDOW_MINUTES * MIN);
  if (recent.length >= KIOSK_MAX_FAILS) return new Date(Date.parse(recent[recent.length - KIOSK_MAX_FAILS]) + LOCK_MINUTES * MIN).toISOString();
  const f = k.fails?.[employeeId];
  if (f?.lockedUntil && Date.parse(f.lockedUntil) > now) return f.lockedUntil;
  return null;
}

/** Record a wrong PIN. Returns attempts left for this employee before the lock (0 = now locked). */
export function recordPinFailure(team: TeamState, employeeId: string, now: number): number {
  const k = kiosk(team);
  const at = new Date(now).toISOString();
  k.recent = [...k.recent.filter((t) => Date.parse(t) > now - PIN_WINDOW_MINUTES * MIN), at].slice(-KIOSK_MAX_FAILS * 2);
  const cur = k.fails[employeeId];
  const fresh = !cur || Date.parse(cur.since) <= now - PIN_WINDOW_MINUTES * MIN || (cur.lockedUntil && Date.parse(cur.lockedUntil) <= now);
  const f = fresh ? { count: 0, since: at } : cur;
  f.count += 1;
  if (f.count >= PIN_MAX_FAILS) f.lockedUntil = new Date(now + LOCK_MINUTES * MIN).toISOString();
  else delete f.lockedUntil;
  k.fails[employeeId] = f;
  return Math.max(0, PIN_MAX_FAILS - f.count);
}

export function clearPinFailures(team: TeamState, employeeId: string) {
  if (team.kiosk?.fails) delete team.kiosk.fails[employeeId];
}
