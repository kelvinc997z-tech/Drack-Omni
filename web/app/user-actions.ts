"use server";

import { field, guarded, type GuardedResult } from "@/lib/auth/guarded-action";
import { ROLE_LABEL, type Role } from "@/lib/auth/roles";
import { changeUserRole, createUser, setUserActive } from "@/lib/auth/user-admin";

export async function createUserAction(_: GuardedResult, f: FormData) {
  return guarded("users.manage", () => {
    const u = createUser({ email: field(f, "email"), name: field(f, "name"), role: field(f, "role"), password: String(f.get("password") ?? "") });
    return `Akun ${u.email} dibuat sebagai ${ROLE_LABEL[u.role as Role]}`;
  });
}

export async function changeRoleAction(_: GuardedResult, f: FormData) {
  return guarded("users.manage", ({ session }) => {
    const u = changeUserRole(field(f, "id"), field(f, "role"), session.userId);
    return `Peran ${u.email} diubah ke ${ROLE_LABEL[u.role as Role]}`;
  });
}

export async function setUserActiveAction(_: GuardedResult, f: FormData) {
  return guarded("users.manage", ({ session }) => {
    const active = field(f, "active") === "1";
    const u = setUserActive(field(f, "id"), active, session.userId);
    return active ? `${u.email} diaktifkan kembali` : `${u.email} dinonaktifkan dan tidak bisa login lagi`;
  });
}
