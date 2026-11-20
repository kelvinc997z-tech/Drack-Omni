"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createSession, deleteSession } from "@/lib/auth/session";
import { normalizeRole } from "@/lib/auth/roles";
import { authenticate, loadUsers } from "@/lib/auth/users";
import { loadSnapshot } from "@/lib/store/snapshot";

export type LoginState = { error?: string; email?: string } | null;

// Simple in-memory throttle: 5 failed attempts per email+IP per 15 minutes (single instance).
const failures = new Map<string, { count: number; until: number }>();
const WINDOW_MS = 15 * 60 * 1000;

function safeNext(next: string) {
  // Only allow same-site relative paths to avoid open redirects.
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/dashboard";
}

export async function loginAction(_: LoginState, f: FormData): Promise<LoginState> {
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const password = String(f.get("password") ?? "");
  const next = safeNext(String(f.get("next") ?? "/dashboard"));
  if (!email || !password) return { error: "Email dan password wajib diisi", email };

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = `${email}|${ip}`;
  const now = Date.now();
  const rec = failures.get(key);
  if (rec && rec.until > now && rec.count >= 5) {
    return { error: `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil((rec.until - now) / 60000)} menit.`, email };
  }

  await loadSnapshot(["users"]);
  let user: ReturnType<typeof authenticate>;
  try {
    user = authenticate(email, password);
  } catch (e) {
    // e.g. ADMIN_PASSWORD shorter than 10 characters
    return { error: (e as Error).message, email };
  }
  if (!user) {
    const cur = rec && rec.until > now ? rec : { count: 0, until: now + WINDOW_MS };
    cur.count++;
    failures.set(key, cur);
    return { error: "Email atau password salah", email };
  }
  failures.delete(key);

  try {
    const role = normalizeRole(loadUsers().find((u) => u.id === user.id)?.role);
    await createSession({ userId: user.id, email: user.email, name: user.name, role, tenantId: user.tenantId });
  } catch (e) {
    return { error: (e as Error).message, email };
  }
  redirect(next);
}

export async function logoutAction() {
  await deleteSession();
  redirect("/login");
}
