import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { getAccess } from "@/lib/auth/access";
import { OAUTH_STATE_COOKIE, signOAuthState } from "@/lib/auth/oauth-state";
import { can } from "@/lib/auth/roles";
import { adapters, KEY_OWNER, MARKETPLACE_MODE, missingKeys } from "@/lib/marketplaces";
import type { Channel } from "@/lib/types";

/** Start the seller OAuth flow: /api/auth/shopee | /api/auth/tiktok | /api/auth/tokopedia */
export async function GET(req: NextRequest, { params }: { params: Promise<{ channel: string }> }) {
  // Connecting a store is "Kelola toko" (stores.manage); deactivated accounts get no access.
  const access = await getAccess();
  if (!access) return new Response("Unauthorized", { status: 401 });
  if (!can(access.role, "stores.manage")) return new Response("Forbidden", { status: 403 });
  const { channel } = await params;
  if (MARKETPLACE_MODE !== "live") return new Response("OAuth hanya tersedia di MARKETPLACE_MODE=live", { status: 400 });
  if (!Object.hasOwn(adapters, channel)) return new Response("Channel tidak dikenal", { status: 404 });

  const missing = missingKeys(channel as Channel);
  if (missing.length) return new Response(`Kunci ${KEY_OWNER[channel as Channel]} belum diatur (${missing.join(", ")}). Tambahkan sebagai Secret di Cloudflare, lalu coba lagi.`, { status: 400 });

  const state = crypto.randomBytes(16).toString("hex");
  // Signed together with the session's tenant and user: the callback attaches stores to this tenant only.
  const signed = await signOAuthState({ state, tenantId: access.tenantId, userId: access.session.userId, channel });
  (await cookies()).set(OAUTH_STATE_COOKIE, signed, { httpOnly: true, sameSite: "lax", secure: true, maxAge: 600, path: "/" });
  // TikTok Shop and Tokopedia share one Partner app with one registered redirect URL (the TikTok callback);
  // the callback decides per authorized shop which channel it is.
  const via = channel === "tokopedia" ? "tiktok" : channel;
  const callback = new URL(`/api/auth/${via}/callback?state=${state}`, process.env.APP_URL ?? req.nextUrl.origin).toString();
  return Response.redirect(adapters[via as Channel].authorizeUrl(callback));
}
