/**
 * Cloudflare Cron Trigger → sync. Used by custom-worker.ts (the Worker entry), kept here so it can be tested.
 *
 * The run goes through the app's own fetch handler to GET /api/cron/sync with CRON_SECRET, so it uses
 * exactly the same code path (and request-scoped D1 snapshot) as an external scheduler would.
 * Demo mode does nothing: a scheduled run must never create simulated orders on the live demo site.
 */
export type ScheduledEnv = { MARKETPLACE_MODE?: string; CRON_SECRET?: string; APP_URL?: string };
export type FetchHandler = (request: Request, env: never, ctx: never) => Promise<Response> | Response;

export async function scheduledSync(env: ScheduledEnv, ctx: unknown, fetchHandler: FetchHandler): Promise<{ skipped?: "demo" | "no-secret"; status?: number }> {
  if (env.MARKETPLACE_MODE !== "live") return { skipped: "demo" };
  if (!env.CRON_SECRET) {
    console.warn("[scheduled] CRON_SECRET belum di-set: sinkron terjadwal dilewati");
    return { skipped: "no-secret" };
  }
  const url = new URL("/api/cron/sync", env.APP_URL || "https://drack.online");
  const res = await fetchHandler(new Request(url, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } }), env as never, ctx as never);
  const body = await res.text();
  if (!res.ok) console.error(`[scheduled] sinkron gagal: HTTP ${res.status} ${body.slice(0, 300)}`);
  else console.log(`[scheduled] sinkron selesai: ${body.slice(0, 300)}`);
  return { status: res.status };
}
