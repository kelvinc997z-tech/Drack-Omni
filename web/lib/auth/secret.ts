// Shared by lib/auth/session.ts and proxy.ts (no server-only import so proxy can use it).
export const SESSION_COOKIE = "session";

const DEV_SECRET = "dev-only-insecure-secret-change-me-0123456789";

export function authSecret() {
  const s = process.env.AUTH_SECRET;
  if (s && s.length >= 32) return new TextEncoder().encode(s);
  if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET (min. 32 karakter) wajib di-set di production");
  return new TextEncoder().encode(DEV_SECRET);
}
