import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { getAccess } from "@/lib/auth/access";
import { OAUTH_STATE_COOKIE, readOAuthState } from "@/lib/auth/oauth-state";
import { setTenantLiveStores } from "@/lib/auth/tenants";
import { can } from "@/lib/auth/roles";
import { addLiveStore, importListings } from "@/lib/erp";
import { adapters, MARKETPLACE_MODE } from "@/lib/marketplaces";
import { mutate } from "@/lib/store/snapshot";
import { withTenant } from "@/lib/tenant";
import type { Channel } from "@/lib/types";

/**
 * OAuth redirect target. Shopee sends ?code&shop_id (one shop) or ?code&main_account_id (a main account
 * with several shops), TikTok sends ?code&state. Every authorized shop becomes a store (or gets its tokens
 * replaced when it is already connected), then its listings are imported.
 *
 * Tenancy: the stores go to the tenant of the session, and only when the signed state cookie was issued
 * to that same tenant and user (lib/auth/oauth-state.ts).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ channel: string }> }) {
  // Connecting a store is "Kelola toko" (stores.manage); deactivated accounts get no access.
  const access = await getAccess();
  if (!access) return new Response("Unauthorized", { status: 401 });
  if (!can(access.role, "stores.manage")) return new Response("Forbidden", { status: 403 });
  const { channel } = await params;
  if (MARKETPLACE_MODE !== "live" || !Object.hasOwn(adapters, channel)) return new Response("Tidak tersedia", { status: 404 });

  const q = req.nextUrl.searchParams;
  const jar = await cookies();
  const signed = await readOAuthState(jar.get(OAUTH_STATE_COOKIE)?.value);
  jar.delete(OAUTH_STATE_COOKIE);
  const expected = signed?.state;
  // TikTok echoes our callback URL (which carries ?state=) in `state`; Shopee keeps our query string.
  const got = q.get("state") ?? "";
  if (!expected || !(got === expected || got.includes(`state=${expected}`))) return new Response("State OAuth tidak valid", { status: 400 });
  // The flow must finish in the business (and by the user) that started it.
  if (signed.tenantId !== access.tenantId || signed.userId !== access.session.userId) return new Response("State OAuth tidak cocok dengan sesi ini. Mulai lagi dari halaman Toko Terhubung.", { status: 400 });
  const tenantId = access.tenantId;

  const code = q.get("code");
  if (!code) return new Response("Kode otorisasi tidak ada", { status: 400 });
  let storeIds: string[];
  try {
    // Not from the URL path for TikTok/Tokopedia: one redirect URL serves both, the shop data decides (shopChannel).
    const base: Channel = channel === "shopee" ? "shopee" : "tiktok";
    const auth = await adapters[base].exchangeCode(code, { shopId: q.get("shop_id") ?? undefined, mainAccountId: q.get("main_account_id") ?? undefined });
    storeIds = await withTenant(tenantId, () =>
      mutate(async () => {
        const ids = await addLiveStore({ channel: base, ...auth });
        setTenantLiveStores(tenantId, true);
        return ids;
      }),
    );
  } catch (e) {
    return new Response(`Gagal menghubungkan toko: ${(e as Error).message}`, { status: 502 });
  }
  // The store is connected either way; a failed import is in the sync log and can be retried with "Impor listing".
  await withTenant(tenantId, async () => {
    for (const id of storeIds) await importListings(id).catch(() => undefined);
  });
  return Response.redirect(new URL("/stores", process.env.APP_URL ?? req.nextUrl.origin));
}
