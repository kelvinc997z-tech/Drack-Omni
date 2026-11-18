import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { markDirty, snapshotDoc } from "../store/snapshot";
import { normalizeRole, type Role } from "./roles";

/**
 * User accounts in a small JSON file (data/users.json, or USERS_FILE).
 * Passwords are hashed with scrypt. Add users with: npm run user:add -- <email> <password> [name]
 */
/** `role` and `active` are optional: records written before roles existed are active Owners. */
export type User = { id: string; email: string; name: string; passwordHash: string; createdAt: string; role?: Role; active?: boolean };
export type PublicUser = Pick<User, "id" | "email" | "name" | "createdAt">;

const USERS_FILE = process.env.USERS_FILE ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "users.json");

export const DEMO_USER = { email: "demo@drack.site", password: "demo12345" };

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPassword(password: string, stored: string) {
  const [alg, saltHex, hashHex] = stored.split("$");
  if (alg !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

export function loadUsers(): User[] {
  return load();
}

export function saveUsers(users: User[]) {
  if (snapshotDoc<User[]>("users")) return markDirty("users", users);
  fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(USERS_FILE), { recursive: true });
  const tmp = `${USERS_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(/*turbopackIgnore: true*/ tmp, JSON.stringify(users, null, 2), { mode: 0o600 });
  fs.renameSync(/*turbopackIgnore: true*/ tmp, /*turbopackIgnore: true*/ USERS_FILE);
}

function load(): User[] {
  const snap = snapshotDoc<User[]>("users");
  // A copy, like a fresh file read: callers mutate the array and then call saveUsers().
  if (snap) return structuredClone(snap.value);
  try {
    return JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ USERS_FILE, "utf8")) as User[];
  } catch {
    return [];
  }
}

/**
 * Admin account from env (ADMIN_EMAIL + ADMIN_PASSWORD), for hosts without a shell or a
 * persistent disk (Cloud Run / Google AI Studio deploys). Takes part in normal login and
 * disables the demo account.
 */
export function envAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return null;
  if (password.length < 10) throw new Error("ADMIN_PASSWORD minimal 10 karakter");
  return { email, password, name: process.env.ADMIN_NAME?.trim() || "Admin" };
}

function safeEqualText(a: string, b: string) {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

/**
 * The demo account works only while no real Owner (active file Owner or env admin) exists, and never in
 * production unless ALLOW_DEMO_LOGIN=1. Staff accounts created from the demo do not switch it off.
 */
export function demoLoginEnabled() {
  return !load().some((u) => u.active !== false && normalizeRole(u.role) === "owner") && !envAdmin() && (process.env.NODE_ENV !== "production" || process.env.ALLOW_DEMO_LOGIN === "1");
}

/**
 * Why nobody can sign in yet, or null when someone can: no env admin, no active account in the user
 * store and the demo account off (production). Shown on /login instead of a bare "wrong password".
 */
export function loginSetupProblem(): string | null {
  try {
    if (demoLoginEnabled() || envAdmin() || load().some((u) => u.active !== false)) return null;
  } catch (e) {
    return (e as Error).message;
  }
  return "Akun admin belum dikonfigurasi. Pemilik toko perlu mengisi secret ADMIN_PASSWORD (dan ADMIN_EMAIL) di pengaturan server, lalu muat ulang halaman ini.";
}

// Unknown emails still pay the scrypt cost, so response time doesn't reveal which emails exist.
// Computed on first use, not at module load (keeps Worker cold starts cheap).
let dummyHash: string | undefined;
const DUMMY_HASH = () => (dummyHash ??= hashPassword(crypto.randomBytes(8).toString("hex")));

export function authenticate(email: string, password: string): PublicUser | null {
  const e = email.trim().toLowerCase();
  if (demoLoginEnabled() && e === DEMO_USER.email) {
    return password === DEMO_USER.password ? { id: "demo", email: DEMO_USER.email, name: "Akun Demo", createdAt: new Date(0).toISOString() } : null;
  }
  const admin = envAdmin();
  if (admin && e === admin.email) {
    return safeEqualText(password, admin.password) ? { id: "env-admin", email: admin.email, name: admin.name, createdAt: new Date(0).toISOString() } : null;
  }
  const user = load().find((u) => u.email === e);
  const ok = verifyPassword(password, user?.passwordHash ?? DUMMY_HASH());
  if (!user || !ok || user.active === false) return null;
  return { id: user.id, email: user.email, name: user.name, createdAt: user.createdAt };
}
