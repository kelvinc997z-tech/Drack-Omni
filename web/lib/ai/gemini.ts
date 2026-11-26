import { AI_ENDPOINT, aiMockEnabled, apiKey, modelFor, NO_KEY_MESSAGE, type AiSpeed } from "./config";
import { parseJsonSafe, validate, type Schema } from "./schema";

/**
 * Gemini REST client (server only): POST {AI_ENDPOINT}/{model}:generateContent with the key in the
 * x-goog-api-key header, structured output (responseMimeType application/json + responseSchema), a
 * timeout per attempt, retries on 429/5xx, safe JSON parsing and a structural check of the reply.
 *
 * Callers pass only the minimal, masked fields they built (see each feature's build*Input); nothing
 * here adds data. The key never appears in an error message or a log line.
 */

export const geminiConfig = {
  timeoutMs: 45_000,
  retries: 2,
  baseDelayMs: Number(process.env.AI_RETRY_BASE_MS) || 800,
  maxDelayMs: 8_000,
};

export type AiErrorCode = "no_key" | "rate_limited" | "timeout" | "network" | "http" | "auth" | "blocked" | "invalid_response";

export class AiError extends Error {
  constructor(
    public code: AiErrorCode,
    message: string,
    public status?: number,
  ) {
    super(message);
    this.name = "AiError";
  }
}

export type GenerateRequest = {
  /** Feature name, for usage counts and logs (never the prompt). */
  feature: string;
  speed?: AiSpeed;
  system: string;
  prompt: string;
  schema: Schema;
  temperature: number;
  maxOutputTokens: number;
  /** Canned reply used when AI_MOCK=1 in development (lib/ai/config.ts). */
  mock: () => unknown;
};

export type GenerateResult = { value: unknown; model: string; inputTokens: number; outputTokens: number; mock: boolean };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function retryDelay(attempt: number, res?: Response) {
  const after = Number(res?.headers.get("retry-after"));
  if (Number.isFinite(after) && after > 0) return Math.min(after * 1000, geminiConfig.maxDelayMs);
  return Math.min(geminiConfig.baseDelayMs * 2 ** attempt, geminiConfig.maxDelayMs);
}

/** The JSON body sent to generateContent (exported for tests). */
export function buildBody(req: Pick<GenerateRequest, "system" | "prompt" | "schema" | "temperature" | "maxOutputTokens">) {
  return {
    systemInstruction: { parts: [{ text: req.system }] },
    contents: [{ role: "user", parts: [{ text: req.prompt }] }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: req.schema,
      temperature: req.temperature,
      maxOutputTokens: req.maxOutputTokens,
    },
  };
}

type GeminiReply = {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  error?: { message?: string; status?: string };
};

function httpError(status: number, body: GeminiReply | null): AiError {
  if (status === 429) return new AiError("rate_limited", "Kuota Gemini sedang penuh (HTTP 429). Coba lagi beberapa menit lagi.", status);
  if (status === 401 || status === 403 || (status === 400 && /api key/i.test(body?.error?.message ?? ""))) {
    return new AiError("auth", "Kunci GEMINI_API_KEY ditolak Google. Periksa secret di Cloudflare.", status);
  }
  if (status === 404) return new AiError("http", "Model Gemini tidak ditemukan. Periksa GEMINI_MODEL_FAST / GEMINI_MODEL_BALANCED.", status);
  if (status >= 500) return new AiError("http", `Server Gemini sedang bermasalah (HTTP ${status}). Coba lagi nanti.`, status);
  return new AiError("http", `Permintaan ke Gemini ditolak (HTTP ${status}).`, status);
}

/**
 * Call Gemini and return the parsed, structurally valid JSON reply.
 * Throws AiError with an Indonesian message for every failure.
 */
export async function generateJson(req: GenerateRequest): Promise<GenerateResult> {
  const model = modelFor(req.speed ?? "fast");
  if (aiMockEnabled()) {
    const value = req.mock();
    const errors = validate(req.schema, value);
    if (errors.length) throw new AiError("invalid_response", `Respons AI tidak sesuai format (${errors[0]}).`);
    return { value, model: `${model} (mock)`, inputTokens: 0, outputTokens: 0, mock: true };
  }
  const key = apiKey();
  if (!key) throw new AiError("no_key", NO_KEY_MESSAGE);

  const url = `${AI_ENDPOINT}/${encodeURIComponent(model)}:generateContent`;
  const body = JSON.stringify(buildBody(req));
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), geminiConfig.timeoutMs);
    let res: Response;
    let text: string;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body,
        signal: controller.signal,
        cache: "no-store",
      });
      text = await res.text();
    } catch {
      if (controller.signal.aborted) throw new AiError("timeout", `Gemini tidak menjawab dalam ${Math.round(geminiConfig.timeoutMs / 1000)} detik. Coba lagi, atau kurangi jumlah data.`);
      if (attempt < geminiConfig.retries) {
        await sleep(retryDelay(attempt));
        continue;
      }
      throw new AiError("network", "Tidak bisa menghubungi server Gemini. Coba lagi nanti.");
    } finally {
      clearTimeout(timer);
    }
    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt < geminiConfig.retries) {
      await sleep(retryDelay(attempt, res));
      continue;
    }
    const parsed = parseJsonSafe(text);
    const reply = parsed.ok && parsed.value && typeof parsed.value === "object" ? (parsed.value as GeminiReply) : null;
    if (!res.ok) throw httpError(res.status, reply);
    if (!reply) throw new AiError("invalid_response", "Respons Gemini bukan JSON.");
    if (reply.promptFeedback?.blockReason) throw new AiError("blocked", "Permintaan ditolak filter keamanan Gemini.");
    const cand = reply.candidates?.[0];
    if (cand?.finishReason === "SAFETY") throw new AiError("blocked", "Jawaban ditahan filter keamanan Gemini.");
    const out = (cand?.content?.parts ?? []).map((p) => p.text ?? "").join("");
    if (!out) throw new AiError("invalid_response", "Gemini mengembalikan jawaban kosong.");
    const json = parseJsonSafe(out);
    if (!json.ok) {
      throw new AiError("invalid_response", cand?.finishReason === "MAX_TOKENS" ? "Jawaban Gemini terpotong (batas token). Coba dengan data lebih sedikit." : "Jawaban Gemini bukan JSON yang valid.");
    }
    const errors = validate(req.schema, json.value);
    if (errors.length) throw new AiError("invalid_response", `Jawaban Gemini tidak sesuai format (${errors[0]}).`);
    return {
      value: json.value,
      model,
      inputTokens: reply.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: reply.usageMetadata?.candidatesTokenCount ?? 0,
      mock: false,
    };
  }
}
