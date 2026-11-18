import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/secret";

// Used when a deactivated account still holds a valid cookie: a server component cannot
// delete cookies, and /login would bounce a signed-in cookie back to the dashboard.
export async function GET(req: NextRequest) {
  const url = new URL("/login", req.nextUrl);
  if (req.nextUrl.searchParams.get("reason") === "nonaktif") url.searchParams.set("reason", "nonaktif");
  const res = NextResponse.redirect(url);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
