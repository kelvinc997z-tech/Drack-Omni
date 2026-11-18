import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { getAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { adapters, MARKETPLACE_MODE } from "@/lib/marketplaces";

/** Start the seller OAuth flow: /api/auth/shopee | /api/auth/tiktok | /api/auth/tokopedia */
export async function GET(req: NextRequest, { params }: { params: Promise<{ channel: string }> }) {
  // Connecting a store is "Kelola toko" (stores.manage); deactivated accounts get no access.
  const access = await getAccess();
  if (!access) return new Response("Unauthorized", { status: 401 });
  if (!can(access.role, "stores.manage")) return new Response("Forbidden", { status: 403 });
  const { channel } = await params;
  if (MARKETPLACE_MODE !== "live") return new Response("OAuth hanya tersedia di MARKETPLACE_MODE=live", { status: 400 });
  if (!Object.hasOwn(adapters, channel)) return new Response("Channel tidak dikenal", { status: 404 });

  const state = crypto.randomBytes(16).toString("hex");
  (await cookies()).set("oauth_state", state, { httpOnly: true, sameSite: "lax", secure: true, maxAge: 600, path: "/" });
  const callback = new URL(`/api/auth/${channel}/callback?state=${state}`, process.env.APP_URL ?? req.nextUrl.origin).toString();
  return Response.redirect(adapters[channel as keyof typeof adapters].authorizeUrl(callback));
}
