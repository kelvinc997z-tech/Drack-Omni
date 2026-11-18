import "server-only";
import crypto from "node:crypto";
import { isRole, normalizeRole, type Role } from "./roles";
import { DEMO_USER, envAdmin, hashPassword, loadUsers, saveUsers, type User } from "./users";

export type UserRow = { id: string; email: string; name: string; role: Role; active: boolean; createdAt: string; builtIn?: "demo" | "env" };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function listUsers(): UserRow[] {
  return loadUsers()
    .map((u) => ({ id: u.id, email: u.email, name: u.name, role: normalizeRole(u.role), active: u.active !== false, createdAt: u.createdAt }))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.email.localeCompare(b.email));
}

/** Accounts that live outside the user file (shown read-only on the Users page). */
export function builtInUsers(demoEnabled: boolean): UserRow[] {
  const rows: UserRow[] = [];
  const admin = envAdmin();
  if (admin) rows.push({ id: "env-admin", email: admin.email, name: admin.name, role: "owner", active: true, createdAt: new Date(0).toISOString(), builtIn: "env" });
  if (demoEnabled) rows.push({ id: "demo", email: DEMO_USER.email, name: "Akun Demo", role: "owner", active: true, createdAt: new Date(0).toISOString(), builtIn: "demo" });
  return rows;
}

export function createUser(input: { email: string; name: string; role: string; password: string }) {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  if (!EMAIL_RE.test(email)) throw new Error("Format email tidak valid");
  if (!name) throw new Error("Nama wajib diisi");
  if (!isRole(input.role)) throw new Error("Peran tidak valid");
  if (input.password.length < 10) throw new Error("Password minimal 10 karakter");
  if (email === DEMO_USER.email || email === envAdmin()?.email) throw new Error("Email ini dipakai akun bawaan");
  const users = loadUsers();
  if (users.some((u) => u.email === email)) throw new Error(`Email ${email} sudah terdaftar`);
  const user: User = { id: crypto.randomUUID(), email, name, passwordHash: hashPassword(input.password), createdAt: new Date().toISOString(), role: input.role, active: true };
  saveUsers([...users, user]);
  return { id: user.id, email, name, role: input.role };
}

function update(id: string, actorId: string, fn: (u: User) => void) {
  if (id === actorId) throw new Error("Anda tidak bisa mengubah peran atau status akun sendiri");
  const users = loadUsers();
  const u = users.find((x) => x.id === id);
  if (!u) throw new Error("Pengguna tidak ditemukan");
  fn(u);
  saveUsers(users);
  return u;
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
