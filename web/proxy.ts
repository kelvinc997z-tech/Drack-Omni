import { jwtVerify } from "jose";
import { NextResponse, type NextRequest } from "next/server";
import { authSecret, SESSION_COOKIE } from "@/lib/auth/secret";

// Optimistic check (cookie signature only). Pages, actions and route handlers re-check via lib/auth/session,
// and role permissions via lib/auth/access (not here: the cookie's role can be stale after a role change).
const PROTECTED = ["/dashboard", "/orders", "/products", "/listings", "/inventory", "/reports", "/stores", "/settings", "/api/auth", "/finance", "/pos", "/users", "/akses-ditolak"];

async function hasSession(token: string | undefined) {
  if (!token) return false;
  try {
    await jwtVerify(token, authSecret(), { algorithms: ["HS256"] });
    return true;
  } catch {
    return false;
  }
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const isProtected = PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));
  const signedIn = await hasSession(req.cookies.get(SESSION_COOKIE)?.value);

  if (isProtected && !signedIn) {
    if (path.startsWith("/api/")) return new NextResponse("Unauthorized", { status: 401 });
    const url = new URL("/login", req.nextUrl);
    url.searchParams.set("next", path + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
  if (path === "/login" && signedIn) return NextResponse.redirect(new URL("/dashboard", req.nextUrl));
  return NextResponse.next();
}

export const config = {
  // Skip static assets and the cron endpoint (it authenticates with CRON_SECRET).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/cron).*)"],
};
