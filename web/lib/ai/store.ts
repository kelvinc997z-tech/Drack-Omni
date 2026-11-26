import { dayKey } from "../format";
import type { DB } from "../types";
import type { AiAuditEntry, AiFeature, AiState } from "./types";

/** History caps, so the tenant document (one D1 row) stays small. */
export const AI_LIMITS = { plans: 10, audit: 300, insights: 12, seo: 20, usageDays: 62 };

/** AI state for writing (created on first use). Call inside writeDB(). */
export function aiOf(db: DB): AiState {
  return (db.ai ??= {});
}

/** AI state for reading (never mutates the snapshot). */
export function readAi(db: DB): AiState {
  return db.ai ?? {};
}

export function pushCapped<T>(list: T[], item: T, cap: number, front = true) {
  if (front) list.unshift(item);
  else list.push(item);
  if (list.length > cap) list.splice(front ? cap : 0, list.length - cap);
}

export function addAudit(db: DB, entry: AiAuditEntry) {
  pushCapped((aiOf(db).audit ??= []), entry, AI_LIMITS.audit);
}

/** Count one model call per feature per day (no prompt content). */
export function recordUsage(db: DB, feature: AiFeature, r: { ok: boolean; inputTokens?: number; outputTokens?: number }, now = new Date()) {
  const usage = (aiOf(db).usage ??= {});
  const day = dayKey(now);
  const c = ((usage[day] ??= {})[feature] ??= { calls: 0, errors: 0, inputTokens: 0, outputTokens: 0 });
  c.calls++;
  if (!r.ok) c.errors++;
  c.inputTokens += r.inputTokens ?? 0;
  c.outputTokens += r.outputTokens ?? 0;
  const days = Object.keys(usage).sort();
  for (const d of days.slice(0, Math.max(0, days.length - AI_LIMITS.usageDays))) delete usage[d];
}

/** Calls and errors per day for the last `days` days, newest first. */
export function usageSummary(db: DB, days = 7, now = new Date()) {
  const usage = readAi(db).usage ?? {};
  const out: { day: string; calls: number; errors: number; tokens: number }[] = [];
  for (let i = 0; i < days; i++) {
    const day = dayKey(new Date(now.getTime() - i * 86400000));
    const f = Object.values(usage[day] ?? {});
    out.push({ day, calls: f.reduce((a, c) => a + (c?.calls ?? 0), 0), errors: f.reduce((a, c) => a + (c?.errors ?? 0), 0), tokens: f.reduce((a, c) => a + (c?.inputTokens ?? 0) + (c?.outputTokens ?? 0), 0) });
  }
  return out;
}
