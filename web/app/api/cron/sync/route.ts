import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { runSyncAllTenants } from "@/lib/erp";

/**
 * Periodic sync: for each tenant with live stores (a bounded round-robin window per run, see
 * runSyncAllTenants), pull orders from every store, then push stock.
 * On Cloudflare the Worker's scheduled() handler (custom-worker.ts) calls this route every 5 minutes in live mode.
 * Elsewhere call it from a scheduler (Vercel Cron, GitHub Actions, crontab):
 *   curl -H "Authorization: Bearer $CRON_SECRET" https://your-app/api/cron/sync
 * Marketplace calls run outside mutate(); each step applies its results in its own short mutate().
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });
  return Response.json({ ok: true, ...(await runSyncAllTenants()) });
}

/** Constant-time comparison so response timing doesn't leak the secret. */
function safeEqual(a: string, b: string) {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}
