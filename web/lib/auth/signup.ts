import "server-only";
import crypto from "node:crypto";
import { createTenantDataFile } from "../db";
import { buildEmptyDB } from "../seed";
import { createDocument, mutate } from "../store/snapshot";
import { newTenantId, tenantDocKey, type Tenant } from "../tenant";
import { accountExistsEmail, codeEmail, noAccountEmail } from "./email-templates";
import { CODE_TTL_MS, requestCode, type SendOutcome } from "./otp";
import { checkBusinessName, updateTenants } from "./tenants";
import { checkPassword, emailTaken, hashPassword, loadUsers, updateUsers, type User } from "./users";

/**
 * Self-registration and password reset on top of the email codes (lib/auth/otp.ts). The callers (server
 * actions in app/signup-actions.ts) load the `users` document first and keep the signed flow cookies.
 */
const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
const MINUTES = CODE_TTL_MS / 60000;

/** Step 1 of /daftar. An email that already has an account gets the "account exists" email instead of a code. */
export function startRegistration(email: string, ip: string): Promise<SendOutcome> {
  const taken = emailTaken(email);
  return requestCode({ purpose: "register", email, ip, compose: (code) => (taken ? accountExistsEmail(appUrl()) : codeEmail(code, "register", MINUTES)) });
}

/** The account whose password the reset flow may change: a stored, active account (not the demo or env admin). */
function resettable(email: string): User | undefined {
  return loadUsers().find((u) => u.email === email && u.active !== false);
}

/** Step 1 of /lupa-password. Without a resettable account the "no account" email goes out instead of a code. */
export function startReset(email: string, ip: string): Promise<SendOutcome> {
  const user = resettable(email);
  return requestCode({ purpose: "reset", email, ip, compose: (code) => (user ? codeEmail(code, "reset", MINUTES) : noAccountEmail(appUrl())) });
}

/** Fingerprint of a password hash, signed into the reset ticket: once the password changes, the ticket is spent. */
export const passwordFingerprint = (hash: string) => crypto.createHash("sha256").update(hash).digest("hex").slice(0, 24);

/** For the reset ticket: the fingerprint of the account's current password, or null when it cannot be reset. */
export function resetFingerprint(email: string) {
  const u = resettable(email);
  return u ? passwordFingerprint(u.passwordHash) : null;
}

export type Registration = { user: User; tenant: Tenant };

/**
 * Last step of /daftar, after the email was verified: a new tenant with EMPTY data (default settings,
 * one warehouse, no demo records) and this user as its Owner. On D1 the tenant's document is created
 * first, then the account and the registry entry are saved together in one mutate().
 */
export async function completeRegistration(input: { email: string; name: string; businessName: string; password: string }): Promise<Registration> {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2) throw new Error("Nama minimal 2 karakter");
  if (name.length > 80) throw new Error("Nama maksimal 80 karakter");
  const businessName = checkBusinessName(input.businessName);
  checkPassword(input.password);
  const tenantId = newTenantId();
  const data = buildEmptyDB(businessName);
  if (!(await createDocument(tenantDocKey(tenantId), data))) createTenantDataFile(tenantId, data);
  const passwordHash = hashPassword(input.password);
  return mutate(() => {
    const createdAt = new Date().toISOString();
    const user = updateUsers((users) => {
      if (emailTaken(input.email) || users.some((u) => u.email === input.email)) throw new Error("Email ini sudah terdaftar. Silakan masuk atau gunakan Lupa password.");
      const u: User = { id: crypto.randomUUID(), email: input.email, name, passwordHash, createdAt, role: "owner", active: true, tenantId };
      users.push(u);
      return u;
    });
    const tenant: Tenant = { id: tenantId, name: businessName, createdAt };
    updateTenants((list) => void list.push(tenant));
    return { user, tenant };
  });
}

/** Last step of /lupa-password: only while the password is still the one the ticket was issued for. */
export async function resetPassword(input: { email: string; password: string; fingerprint: string }) {
  checkPassword(input.password);
  const passwordHash = hashPassword(input.password);
  return mutate(() =>
    updateUsers((users) => {
      const u = users.find((x) => x.email === input.email && x.active !== false);
      if (!u || passwordFingerprint(u.passwordHash) !== input.fingerprint) throw new Error("Tautan ganti password sudah tidak berlaku. Minta kode baru.");
      u.passwordHash = passwordHash;
      return { id: u.id, email: u.email };
    }),
  );
}
