import "server-only";
import path from "node:path";
import type { D1Like } from "../store/d1";
import { readJsonFile, withFileLock, writeJsonAtomic } from "../store/file-lock";
import { d1Binding } from "../store/snapshot";
import { USERS_FILE } from "./users";

/**
 * Storage of pending email codes and rate-limit events. On Cloudflare it is D1 (tables auth_codes and
 * auth_rate_events, migrations/0002_tenancy_auth_codes.sql), so every Worker isolate sees the same
 * attempts and limits. Elsewhere (next dev, tests, cPanel) a JSON file next to the users file, under a
 * file lock. Every operation that decides a limit is a single conditional write, so parallel requests
 * cannot both pass a check.
 */
export type CodeRow = { codeHash: string; expiresAt: number; attempts: number; sentAt: number; consumedAt: number | null };

export interface OtpStore {
  get(emailHash: string, purpose: string): Promise<CodeRow | null>;
  /** Store a new code (attempts reset) unless one was sent after `cooldownSince`. False while in cooldown. */
  issue(emailHash: string, purpose: string, row: { codeHash: string; expiresAt: number; sentAt: number }, cooldownSince: number): Promise<boolean>;
  remove(emailHash: string, purpose: string): Promise<void>;
  /** Count one attempt when the code is still usable; returns the row after counting, or null (no code, used, expired or locked). */
  attempt(emailHash: string, purpose: string, now: number, maxAttempts: number): Promise<CodeRow | null>;
  /** Mark the code used, only if it is still the same unused code. False when someone else used it first. */
  consume(emailHash: string, purpose: string, codeHash: string, now: number): Promise<boolean>;
  countEvents(bucket: string, since: number): Promise<number>;
  addEvents(buckets: string[], at: number): Promise<void>;
  /** Drop rate events and codes older than `before`. */
  prune(before: number): Promise<void>;
}

type Raw = { code_hash: string; expires_at: number; attempts: number; sent_at: number; consumed_at: number | null };
const fromRaw = (r: Raw): CodeRow => ({ codeHash: r.code_hash, expiresAt: Number(r.expires_at), attempts: Number(r.attempts), sentAt: Number(r.sent_at), consumedAt: r.consumed_at == null ? null : Number(r.consumed_at) });
const COLS = "code_hash, expires_at, attempts, sent_at, consumed_at";

export function d1OtpStore(db: D1Like): OtpStore {
  return {
    async get(emailHash, purpose) {
      const { results } = await db.prepare(`SELECT ${COLS} FROM auth_codes WHERE email_hash = ? AND purpose = ?`).bind(emailHash, purpose).all<Raw>();
      return results[0] ? fromRaw(results[0]) : null;
    },
    async issue(emailHash, purpose, row, cooldownSince) {
      const { results } = await db
        .prepare(
          `INSERT INTO auth_codes (email_hash, purpose, code_hash, expires_at, attempts, sent_at, consumed_at) VALUES (?, ?, ?, ?, 0, ?, NULL)
           ON CONFLICT (email_hash, purpose) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, sent_at = excluded.sent_at, consumed_at = NULL
           WHERE auth_codes.sent_at <= ? RETURNING sent_at`,
        )
        .bind(emailHash, purpose, row.codeHash, row.expiresAt, row.sentAt, cooldownSince)
        .all();
      return results.length > 0;
    },
    async remove(emailHash, purpose) {
      await db.prepare("DELETE FROM auth_codes WHERE email_hash = ? AND purpose = ?").bind(emailHash, purpose).run();
    },
    async attempt(emailHash, purpose, now, maxAttempts) {
      const { results } = await db
        .prepare(`UPDATE auth_codes SET attempts = attempts + 1 WHERE email_hash = ? AND purpose = ? AND consumed_at IS NULL AND expires_at > ? AND attempts < ? RETURNING ${COLS}`)
        .bind(emailHash, purpose, now, maxAttempts)
        .all<Raw>();
      return results[0] ? fromRaw(results[0]) : null;
    },
    async consume(emailHash, purpose, codeHash, now) {
      const { results } = await db
        .prepare("UPDATE auth_codes SET consumed_at = ? WHERE email_hash = ? AND purpose = ? AND consumed_at IS NULL AND code_hash = ? RETURNING sent_at")
        .bind(now, emailHash, purpose, codeHash)
        .all();
      return results.length > 0;
    },
    async countEvents(bucket, since) {
      const { results } = await db.prepare("SELECT COUNT(*) AS n FROM auth_rate_events WHERE bucket = ? AND at > ?").bind(bucket, since).all<{ n: number }>();
      return Number(results[0]?.n ?? 0);
    },
    async addEvents(buckets, at) {
      if (buckets.length) await db.batch(buckets.map((b) => db.prepare("INSERT INTO auth_rate_events (bucket, at) VALUES (?, ?)").bind(b, at)));
    },
    async prune(before) {
      await db.batch([db.prepare("DELETE FROM auth_rate_events WHERE at < ?").bind(before), db.prepare("DELETE FROM auth_codes WHERE expires_at < ?").bind(before)]);
    },
  };
}

type FileData = { codes: Record<string, CodeRow>; events: { bucket: string; at: number }[] };

/** File backend equivalent, same semantics (each operation runs under the file lock). */
export function fileOtpStore(file: string): OtpStore {
  const key = (e: string, p: string) => `${p}:${e}`;
  const read = () => readJsonFile<FileData>(file, { codes: {}, events: [] });
  const change = <T>(fn: (d: FileData) => T): T =>
    withFileLock(file, () => {
      const d = read();
      const r = fn(d);
      writeJsonAtomic(file, d, { mode: 0o600 });
      return r;
    });
  return {
    async get(e, p) {
      return read().codes[key(e, p)] ?? null;
    },
    async issue(e, p, row, cooldownSince) {
      return change((d) => {
        const cur = d.codes[key(e, p)];
        if (cur && cur.sentAt > cooldownSince) return false;
        d.codes[key(e, p)] = { ...row, attempts: 0, consumedAt: null };
        return true;
      });
    },
    async remove(e, p) {
      change((d) => void delete d.codes[key(e, p)]);
    },
    async attempt(e, p, now, max) {
      return change((d) => {
        const cur = d.codes[key(e, p)];
        if (!cur || cur.consumedAt !== null || cur.expiresAt <= now || cur.attempts >= max) return null;
        cur.attempts++;
        return { ...cur };
      });
    },
    async consume(e, p, codeHash, now) {
      return change((d) => {
        const cur = d.codes[key(e, p)];
        if (!cur || cur.consumedAt !== null || cur.codeHash !== codeHash) return false;
        cur.consumedAt = now;
        return true;
      });
    },
    async countEvents(bucket, since) {
      return read().events.filter((x) => x.bucket === bucket && x.at > since).length;
    },
    async addEvents(buckets, at) {
      change((d) => void d.events.push(...buckets.map((bucket) => ({ bucket, at }))));
    },
    async prune(before) {
      change((d) => {
        d.events = d.events.filter((x) => x.at >= before);
        for (const [k, c] of Object.entries(d.codes)) if (c.expiresAt < before) delete d.codes[k];
      });
    },
  };
}

const AUTH_CODES_FILE = process.env.AUTH_CODES_FILE ?? path.join(/*turbopackIgnore: true*/ path.dirname(USERS_FILE), "auth-codes.json");

let override: OtpStore | undefined;
/** Tests: use this store (e.g. d1OtpStore over SQLite) instead of the default. */
export function setOtpStoreForTests(store: OtpStore | undefined) {
  override = store;
}

export function otpStore(): OtpStore {
  if (override) return override;
  const db = d1Binding();
  return db ? d1OtpStore(db) : fileOtpStore(AUTH_CODES_FILE);
}
