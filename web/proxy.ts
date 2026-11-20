import { jwtVerify } from "jose";
import { NextResponse, type NextRequest } from "next/server";
import { PATH_PERMISSION } from "@/lib/auth/roles";
import { authSecret, SESSION_COOKIE } from "@/lib/auth/secret";

// Optimistic check (cookie signature only). Pages, actions and route handlers re-check via lib/auth/session,
// and role permissions via lib/auth/access (not here: the cookie's role can be stale after a role change).
// Every permission-gated area (returns, packing, purchasing, stocktake, ...) is protected too.
const PROTECTED = [...new Set(["/dashboard", "/api/auth", "/akses-ditolak", ...PATH_PERMISSION.map(([p]) => p)])];

/** Public without a session: landing (Indonesian and English), login, and the legal pages the marketplace partner review links to. */
const PUBLIC_PAGES = ["/", "/en", "/login", "/kebijakan-privasi", "/syarat-layanan"];
/** Public flows with steps below them: self-registration and password reset by email code. */
const PUBLIC_FLOWS = ["/daftar", "/lupa-password"];
const inFlow = (path: string) => PUBLIC_FLOWS.some((p) => path === p || path.startsWith(`${p}/`));

async function hasSession(token: string | undefined) {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, authSecret(), { algorithms: ["HS256"] });
    // Other tokens signed with AUTH_SECRET (OAuth state, email-code tickets) carry a `typ`; never a session.
    return payload.typ === undefined;
  } catch {
    return false;
  }
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const isProtected = !PUBLIC_PAGES.includes(path) && !inFlow(path) && PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));
  const signedIn = await hasSession(req.cookies.get(SESSION_COOKIE)?.value);

  if (isProtected && !signedIn) {
    if (path.startsWith("/api/")) return new NextResponse("Unauthorized", { status: 401 });
    const url = new URL("/login", req.nextUrl);
    url.searchParams.set("next", path + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
  // Signed in already: no login or registration form (password reset stays reachable).
  if ((path === "/login" || path === "/daftar") && signedIn) return NextResponse.redirect(new URL("/dashboard", req.nextUrl));
  // Tell getDB() (lib/data.ts) which path is being rendered so it can check the path's permission.
  // Always overwritten here, so a client cannot spoof it.
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-drack-path", path);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  // Skip static assets and the cron endpoint (it authenticates with CRON_SECRET).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/cron).*)"],
};
