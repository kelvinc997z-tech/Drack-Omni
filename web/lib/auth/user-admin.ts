import "server-only";
import crypto from "node:crypto";
import { currentTenant, DEMO_TENANT, PRIMARY_TENANT } from "../tenant";
import { isRole, normalizeRole, type Role } from "./roles";
import { checkPassword, DEMO_USER, emailTaken, envAdmin, hashPassword, loadUsers, updateUsers, userTenant, type User } from "./users";

export type UserRow = { id: string; email: string; name: string; role: Role; active: boolean; createdAt: string; builtIn?: "demo" | "env" };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Everything here works on the accounts of the current tenant only (lib/tenant.ts): an Owner lists,
 * creates and changes the users of their own business, never another's.
 */
export function listUsers(): UserRow[] {
  const tenant = currentTenant();
  return loadUsers()
    .filter((u) => userTenant(u) === tenant)
    .map((u) => ({ id: u.id, email: u.email, name: u.name, role: normalizeRole(u.role), active: u.active !== false, createdAt: u.createdAt }))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.email.localeCompare(b.email));
}

/** Accounts that live outside the user file (shown read-only on the Users page). */
export function builtInUsers(demoEnabled: boolean): UserRow[] {
  const rows: UserRow[] = [];
  const tenant = currentTenant();
  const admin = tenant === PRIMARY_TENANT ? envAdmin() : null;
  if (admin) rows.push({ id: "env-admin", email: admin.email, name: admin.name, role: "owner", active: true, createdAt: new Date(0).toISOString(), builtIn: "env" });
  if (demoEnabled && tenant === DEMO_TENANT) rows.push({ id: "demo", email: DEMO_USER.email, name: "Akun Demo", role: "owner", active: true, createdAt: new Date(0).toISOString(), builtIn: "demo" });
  return rows;
}

export function createUser(input: { email: string; name: string; role: string; password: string }) {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  if (!EMAIL_RE.test(email)) throw new Error("Format email tidak valid");
  if (!name) throw new Error("Nama wajib diisi");
  if (!isRole(input.role)) throw new Error("Peran tidak valid");
  checkPassword(input.password);
  if (email === DEMO_USER.email || email === envAdmin()?.email) throw new Error("Email ini dipakai akun bawaan");
  const tenantId = currentTenant();
  const role = input.role;
  // Emails are unique across all businesses: login is by email alone.
  const user = updateUsers((users) => {
    if (emailTaken(email) || users.some((u) => u.email === email)) throw new Error(`Email ${email} sudah terdaftar`);
    const u: User = { id: crypto.randomUUID(), email, name, passwordHash: hashPassword(input.password), createdAt: new Date().toISOString(), role, active: true, tenantId };
    users.push(u);
    return u;
  });
  return { id: user.id, email, name, role };
}

function update(id: string, actorId: string, fn: (u: User) => void) {
  if (id === actorId) throw new Error("Anda tidak bisa mengubah peran atau status akun sendiri");
  const tenant = currentTenant();
  return updateUsers((users) => {
    // Another tenant's account reads as missing.
    const u = users.find((x) => x.id === id && userTenant(x) === tenant);
    if (!u) throw new Error("Pengguna tidak ditemukan");
    fn(u);
    return u;
  });
}

export function changeUserRole(id: string, role: string, actorId: string) {
  if (!isRole(role)) throw new Error("Peran tidak valid");
  return update(id, actorId, (u) => {
    u.role = role;
  });
}

export function setUserActive(id: string, active: boolean, actorId: string) {
  return update(id, actorId, (u) => {
    u.active = active;
  });
}
