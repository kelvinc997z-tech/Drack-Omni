import "server-only";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { isTenantId, PRIMARY_TENANT } from "../tenant";
import { normalizeRole, type Role } from "./roles";
import { authSecret, SESSION_COOKIE } from "./secret";

const MAX_AGE_S = 7 * 24 * 3600;

/**
 * `role` is a hint for the UI; lib/auth/access.ts re-reads it from the user store before enforcing.
 * `tenantId` is the business every read and write of this session is scoped to (lib/tenant.ts); access.ts
 * also checks it against the user record, so a token never reaches another tenant's data.
 */
export type Session = { userId: string; email: string; name: string; role: Role; tenantId: string };

type SessionInput = Omit<Session, "role" | "tenantId"> & { role?: Role; tenantId?: string };

/** Tokens signed without a role decode as Owner; without a tenant (cookies from before tenancy, tests) as tenant #1. */
export async function encrypt(payload: SessionInput) {
  return new SignJWT({ ...payload, role: normalizeRole(payload.role), tenantId: isTenantId(payload.tenantId) ? payload.tenantId : PRIMARY_TENANT })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_S}s`)
    .sign(authSecret());
}

export async function decrypt(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, authSecret(), { algorithms: ["HS256"] });
    // Other tokens signed with AUTH_SECRET (OAuth state, OTP tickets) carry a `typ` and are never sessions.
    if (payload.typ !== undefined || typeof payload.userId !== "string" || typeof payload.email !== "string") return null;
    return {
      userId: payload.userId,
      email: payload.email,
      name: String(payload.name ?? ""),
      role: normalizeRole(payload.role),
      tenantId: isTenantId(payload.tenantId) ? payload.tenantId : PRIMARY_TENANT,
    };
  } catch {
    return null;
  }
}

export async function createSession(s: SessionInput) {
  (await cookies()).set(SESSION_COOKIE, await encrypt(s), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_S,
  });
}

export async function deleteSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Current session or null (memoized per request). */
export const getSession = cache(async () => decrypt((await cookies()).get(SESSION_COOKIE)?.value));

/** For protected layouts/pages: redirects to /login when signed out. */
export async function requireSession() {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

/** For server actions and route handlers: throws when signed out. */
export async function assertSession() {
  const s = await getSession();
  if (!s) throw new Error("Sesi berakhir, silakan login lagi");
  return s;
}
