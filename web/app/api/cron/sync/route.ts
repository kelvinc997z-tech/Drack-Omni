import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { pullOrders, syncStock } from "@/lib/erp";
import { mutate } from "@/lib/store/snapshot";

/**
 * Periodic sync: pull orders from every store, then push stock.
 * Call every few minutes from a scheduler (Vercel Cron, GitHub Actions, crontab):
 *   curl -H "Authorization: Bearer $CRON_SECRET" https://your-app/api/cron/sync
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });
  const { orders, stock } = await mutate(async () => ({ orders: await pullOrders(), stock: await syncStock() }));
  return Response.json({ ok: true, orders, stockUpdates: stock.length, failed: stock.filter((s) => !s.ok).length });
}

/** Constant-time comparison so response timing doesn't leak the secret. */
function safeEqual(a: string, b: string) {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}
