import "server-only";
import crypto from "node:crypto";
import path from "node:path";
import { readJsonFile, withFileLock, writeJsonAtomic } from "../store/file-lock";
import { markDirty, snapshotDoc } from "../store/snapshot";
import { DEMO_TENANT, isTenantId, PRIMARY_TENANT } from "../tenant";
import { normalizeRole, type Role } from "./roles";

/**
 * User accounts in a small JSON file (data/users.json, or USERS_FILE).
 * Passwords are hashed with scrypt. Add users with: npm run user:add -- <email> <password> [name]
 */
/**
 * `role` and `active` are optional: records written before roles existed are active Owners.
 * `tenantId` is optional too: records written before tenancy belong to tenant #1 (lib/tenant.ts).
 * Emails are unique across all tenants (login is by email alone).
 */
export type User = { id: string; email: string; name: string; passwordHash: string; createdAt: string; role?: Role; active?: boolean; tenantId?: string };
export type PublicUser = Pick<User, "id" | "email" | "name" | "createdAt"> & { tenantId: string };

export const USERS_FILE = process.env.USERS_FILE ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "users.json");

/** The tenant a user record belongs to (tenant #1 for records from before tenancy). */
export function userTenant(u: Pick<User, "tenantId">): string {
  return isTenantId(u.tenantId) ? u.tenantId : PRIMARY_TENANT;
}

/** Built-in accounts: the demo account has its own tenant, the env admin is Owner of tenant #1. */
export const DEMO_USER_ID = "demo";
export const ENV_ADMIN_ID = "env-admin";
export const BUILT_IN_TENANT: Record<string, string> = { [DEMO_USER_ID]: DEMO_TENANT, [ENV_ADMIN_ID]: PRIMARY_TENANT };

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
  writeJsonAtomic(USERS_FILE, users, { pretty: true, mode: 0o600 });
}

/**
 * Read-modify-write of the account list. On the file backend it runs under the file lock, so two
 * registrations at the same time cannot drop each other's account; on D1 inside mutate() the version
 * check does the same.
 */
export function updateUsers<T>(fn: (users: User[]) => T): T {
  const run = () => {
    const users = load();
    const result = fn(users);
    saveUsers(users);
    return result;
  };
  return snapshotDoc<User[]>("users") ? run() : withFileLock(USERS_FILE, run);
}

function load(): User[] {
  const snap = snapshotDoc<User[]>("users");
  // A copy, like a fresh file read: callers mutate the array and then call saveUsers().
  if (snap) return structuredClone(snap.value);
  try {
    return readJsonFile<User[]>(USERS_FILE, []);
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
 * The demo account works only while tenant #1 has no real Owner (active Owner account or env admin), and
 * never in production unless ALLOW_DEMO_LOGIN=1. It always works in its own demo tenant, so it never
 * sees a real business's data. Owners of self-registered businesses do not switch it off.
 */
export function demoLoginEnabled() {
  return (
    !load().some((u) => u.active !== false && normalizeRole(u.role) === "owner" && userTenant(u) === PRIMARY_TENANT) &&
    !envAdmin() &&
    (process.env.NODE_ENV !== "production" || process.env.ALLOW_DEMO_LOGIN === "1")
  );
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
    return password === DEMO_USER.password ? { id: DEMO_USER_ID, email: DEMO_USER.email, name: "Akun Demo", createdAt: new Date(0).toISOString(), tenantId: DEMO_TENANT } : null;
  }
  const admin = envAdmin();
  if (admin && e === admin.email) {
    return safeEqualText(password, admin.password) ? { id: ENV_ADMIN_ID, email: admin.email, name: admin.name, createdAt: new Date(0).toISOString(), tenantId: PRIMARY_TENANT } : null;
  }
  const user = load().find((u) => u.email === e);
  const ok = verifyPassword(password, user?.passwordHash ?? DUMMY_HASH());
  if (!user || !ok || user.active === false) return null;
  return { id: user.id, email: user.email, name: user.name, createdAt: user.createdAt, tenantId: userTenant(user) };
}

/** Emails that belong to an account, a built-in one included (registration and reset never reveal this). */
export function emailTaken(email: string) {
  const e = email.trim().toLowerCase();
  return e === DEMO_USER.email || e === envAdmin()?.email || load().some((u) => u.email === e);
}

/** Password rules shared by the Users page, registration and reset. */
export function checkPassword(password: string) {
  if (password.length < 10) throw new Error("Password minimal 10 karakter");
  if (password.length > 200) throw new Error("Password maksimal 200 karakter");
}
