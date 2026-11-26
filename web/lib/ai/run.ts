import "server-only";
import { otpStore } from "../auth/otp-store";
import { writeDB } from "../db";
import { mutate } from "../store/snapshot";
import { currentTenant } from "../tenant";
import { aiStatus, callsPerHour, NO_KEY_MESSAGE } from "./config";
import { AiError, generateJson, type GenerateRequest, type GenerateResult } from "./gemini";
import { recordUsage } from "./store";
import type { AiFeature } from "./types";

const HOUR = 3600 * 1000;

/** Rate-limit bucket of a business. Stored with the auth rate events (D1 auth_rate_events, or the auth-codes file). */
export const aiBucket = (tenantId: string) => `ai:${tenantId}`;

/**
 * Take one AI call from the business's hourly allowance, or throw rate_limited. Counts attempts, not
 * successes, because a failed or slow call can still cost money. The count-then-add is not one atomic
 * write; at worst two parallel requests both pass at the limit, which is fine for a cost cap.
 */
export async function takeAiQuota(tenantId: string, now = Date.now()) {
  const store = otpStore();
  const limit = callsPerHour();
  const bucket = aiBucket(tenantId);
  const used = await store.countEvents(bucket, now - HOUR);
  if (used >= limit) {
    throw new AiError("rate_limited", `Batas ${limit} permintaan AI per jam untuk bisnis ini sudah tercapai. Coba lagi nanti.`);
  }
  await store.addEvents([bucket], now);
  // The OTP flow prunes too; AI events older than a day are never needed.
  if (Math.random() < 0.05) await store.prune(now - 24 * HOUR);
  return { used: used + 1, limit };
}

/** Calls used in the last hour (for the "x dari 30 per jam" hint). */
export async function aiQuotaUsed(tenantId: string, now = Date.now()) {
  return { used: await otpStore().countEvents(aiBucket(tenantId), now - HOUR), limit: callsPerHour() };
}

/**
 * The one way features call Gemini: checks the key, takes quota for the current business, calls the
 * model and records usage counts (feature, tokens, ok/error) in the tenant document and the log.
 * Must run outside mutate(): the model call can take 40 s and must not be repeated on a retry.
 */
export async function callAi(feature: AiFeature, req: Omit<GenerateRequest, "feature">): Promise<GenerateResult> {
  const status = aiStatus();
  if (!status.enabled) throw new AiError("no_key", NO_KEY_MESSAGE);
  const tenant = currentTenant();
  await takeAiQuota(tenant);
  const started = Date.now();
  let result: GenerateResult | null = null;
  let error: AiError | null = null;
  try {
    result = await generateJson({ ...req, feature });
    return result;
  } catch (e) {
    error = e instanceof AiError ? e : new AiError("invalid_response", "Gagal memproses jawaban AI.");
    throw error;
  } finally {
    const ok = !!result;
    console.info(`[ai] tenant=${tenant} feature=${feature} model=${result?.model ?? "-"} ok=${ok ? 1 : 0}${error ? ` error=${error.code}` : ""} in=${result?.inputTokens ?? 0} out=${result?.outputTokens ?? 0} ms=${Date.now() - started}`);
    try {
      await mutate(() => writeDB((db) => recordUsage(db, feature, { ok, inputTokens: result?.inputTokens, outputTokens: result?.outputTokens })));
    } catch (e) {
      console.error("[ai] usage not recorded:", (e as Error).message);
    }
  }
}

/** Indonesian message for any error thrown by an AI step (AiError messages are already user-facing). */
export function aiErrorMessage(e: unknown) {
  return e instanceof Error ? e.message : "Terjadi kesalahan saat menghubungi AI.";
}
