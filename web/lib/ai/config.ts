// Gemini settings, read at call time: on Cloudflare Workers process.env is filled per request.

/** Defaults mirror the Android app (app/src/main/java/com/example/ai/AiModelConfig.kt). */
export const DEFAULT_MODEL_FAST = "gemini-3.5-flash-lite";
export const DEFAULT_MODEL_BALANCED = "gemini-3.8-flash";

export type AiSpeed = "fast" | "balanced";

export const AI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

/** AI calls per business per rolling hour (cost control). Override with AI_CALLS_PER_HOUR. */
export const DEFAULT_CALLS_PER_HOUR = 30;

export const NO_KEY_MESSAGE = "AI belum diaktifkan (GEMINI_API_KEY)";

export function modelFor(speed: AiSpeed) {
  const fromEnv = speed === "fast" ? process.env.GEMINI_MODEL_FAST : process.env.GEMINI_MODEL_BALANCED;
  const name = fromEnv?.trim() || (speed === "fast" ? DEFAULT_MODEL_FAST : DEFAULT_MODEL_BALANCED);
  // The name goes into the URL path: allow model-id characters only.
  return /^[a-zA-Z0-9._-]{1,80}$/.test(name) ? name : speed === "fast" ? DEFAULT_MODEL_FAST : DEFAULT_MODEL_BALANCED;
}

export function callsPerHour() {
  const n = Number(process.env.AI_CALLS_PER_HOUR);
  return Number.isInteger(n) && n > 0 && n <= 1000 ? n : DEFAULT_CALLS_PER_HOUR;
}

/**
 * Canned responses instead of Gemini, for local UI checks without a key (`AI_MOCK=1` with `next dev`).
 * A production build inlines NODE_ENV = "production", so this is constant false there and cannot be
 * switched on by setting the variable on the server.
 */
export function aiMockEnabled() {
  if (process.env.NODE_ENV === "production") return false;
  return process.env.AI_MOCK === "1";
}

export function apiKey(): string | null {
  const k = process.env.GEMINI_API_KEY?.trim();
  return k ? k : null;
}

export type AiStatus = { enabled: boolean; mock: boolean; message: string | null };

/** Whether AI pages may call the model. Without a key (and without the dev mock) they show NO_KEY_MESSAGE. */
export function aiStatus(): AiStatus {
  if (aiMockEnabled()) return { enabled: true, mock: true, message: null };
  return apiKey() ? { enabled: true, mock: false, message: null } : { enabled: false, mock: false, message: NO_KEY_MESSAGE };
}
