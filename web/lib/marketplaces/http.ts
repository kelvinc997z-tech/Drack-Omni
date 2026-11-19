import type { Channel } from "../types";
import { MarketplaceError } from "./types";

/** Tunables. MARKETPLACE_RETRY_BASE_MS shortens the backoff (the test setup sets it to 1). */
export const httpConfig = { timeoutMs: 15_000, retries: 3, baseDelayMs: Number(process.env.MARKETPLACE_RETRY_BASE_MS) || 500, maxDelayMs: 8_000 };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function retryDelay(attempt: number, res?: Response) {
  const after = Number(res?.headers.get("retry-after"));
  if (Number.isFinite(after) && after > 0) return Math.min(after * 1000, httpConfig.maxDelayMs, httpConfig.baseDelayMs * 16);
  return Math.min(httpConfig.baseDelayMs * 2 ** attempt, httpConfig.maxDelayMs);
}

/**
 * fetch + JSON for marketplace APIs:
 *  - every attempt is cut off after httpConfig.timeoutMs (AbortController);
 *  - 429 and 5xx are retried with exponential backoff (Retry-After honoured), at most httpConfig.retries times;
 *  - network errors and timeouts are retried only when `retryNetwork` is true (default: GET only), because a
 *    POST that timed out may already have been applied (e.g. a rotating refresh token);
 *  - the body is parsed safely: a non-JSON body becomes a MarketplaceError instead of a SyntaxError.
 * Errors that are worth trying again later (timeouts, 429/5xx after the last retry) carry `transient = true`.
 */
export async function requestJson(channel: Channel, url: string, init: RequestInit = {}, opts: { retryNetwork?: boolean } = {}): Promise<{ res: Response; json: unknown }> {
  const method = (init.method ?? "GET").toUpperCase();
  const retryNetwork = opts.retryNetwork ?? method === "GET";
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), httpConfig.timeoutMs);
    let res: Response;
    let text: string;
    try {
      res = await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
      text = await res.text();
    } catch (e) {
      const timedOut = controller.signal.aborted;
      if (retryNetwork && attempt < httpConfig.retries) {
        await sleep(retryDelay(attempt));
        continue;
      }
      throw new MarketplaceError(channel, timedOut ? `Tidak ada respons dalam ${Math.round(httpConfig.timeoutMs / 1000)} detik` : `Gagal menghubungi server: ${(e as Error).message}`, undefined, true);
    } finally {
      clearTimeout(timer);
    }
    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt < httpConfig.retries) {
      await sleep(retryDelay(attempt, res));
      continue;
    }
    let json: unknown;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      throw new MarketplaceError(channel, `Respons bukan JSON (HTTP ${res.status})`, text.slice(0, 200), retryable);
    }
    if (retryable) {
      const j = json as { message?: string; msg?: string };
      throw new MarketplaceError(channel, j?.message || j?.msg || `HTTP ${res.status}`, json, true);
    }
    return { res, json };
  }
}
