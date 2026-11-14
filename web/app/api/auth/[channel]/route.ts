import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { adapters, MARKETPLACE_MODE } from "@/lib/marketplaces";

/** Start the seller OAuth flow: /api/auth/shopee | /api/auth/tiktok | /api/auth/tokopedia */
export async function GET(req: NextRequest, { params }: { params: Promise<{ channel: string }> }) {
  if (!(await getSession())) return new Response("Unauthorized", { status: 401 });
  const { channel } = await params;
  if (MARKETPLACE_MODE !== "live") return new Response("OAuth hanya tersedia di MARKETPLACE_MODE=live", { status: 400 });
  if (!Object.hasOwn(adapters, channel)) return new Response("Channel tidak dikenal", { status: 404 });

  const state = crypto.randomBytes(16).toString("hex");
  (await cookies()).set("oauth_state", state, { httpOnly: true, sameSite: "lax", secure: true, maxAge: 600, path: "/" });
  const callback = new URL(`/api/auth/${channel}/callback?state=${state}`, process.env.APP_URL ?? req.nextUrl.origin).toString();
  return Response.redirect(adapters[channel as keyof typeof adapters].authorizeUrl(callback));
}
