import "server-only";
import fs from "node:fs";
import path from "node:path";
import { buildSeed } from "./seed";
import type { DB } from "./types";

/**
 * Minimal JSON-file database. Fine for one small shop on one server (VPS or cPanel);
 * swap for Postgres/MySQL (e.g. via Prisma or Drizzle) when traffic or team size grows.
 */
const DATA_FILE = process.env.ERP_DATA_FILE ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "db.json");

let cache: DB | null = null;
let cacheMtime = -1;

function mtimeOf(file: string) {
  try {
    return fs.statSync(/*turbopackIgnore: true*/ file).mtimeMs;
  } catch {
    return -1;
  }
}

/**
 * Load the DB, re-reading the file when another process changed it.
 * Hosts like cPanel (Passenger) may run several Node processes for one app,
 * so an in-memory copy alone would go stale.
 */
function load(): DB {
  const mtime = mtimeOf(DATA_FILE);
  if (cache && mtime === cacheMtime) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ DATA_FILE, "utf8")) as DB;
    cacheMtime = mtime;
  } catch {
    cache = buildSeed();
    persist(cache);
  }
  return cache;
}

function persist(db: DB) {
  fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(DATA_FILE), { recursive: true });
  const tmp = `${DATA_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(/*turbopackIgnore: true*/ tmp, JSON.stringify(db));
  fs.renameSync(/*turbopackIgnore: true*/ tmp, /*turbopackIgnore: true*/ DATA_FILE);
  cacheMtime = mtimeOf(DATA_FILE);
}

const LOCK_FILE = `${DATA_FILE}.lock`;
const LOCK_STALE_MS = 10_000;
const sleeper = new Int32Array(new SharedArrayBuffer(4));

/** Cross-process write lock (lock file created with O_EXCL); stale locks are broken after 10s. */
function withLock<T>(fn: () => T): T {
  fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(DATA_FILE), { recursive: true });
  const deadline = Date.now() + 5_000;
  let fd: number | null = null;
  while (fd === null) {
    try {
      fd = fs.openSync(/*turbopackIgnore: true*/ LOCK_FILE, "wx");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      if (Date.now() - mtimeOf(LOCK_FILE) > LOCK_STALE_MS) {
        fs.rmSync(/*turbopackIgnore: true*/ LOCK_FILE, { force: true });
        continue;
      }
      if (Date.now() > deadline) throw new Error("Data sedang dipakai proses lain, coba lagi");
      Atomics.wait(sleeper, 0, 0, 25);
    }
  }
  try {
    return fn();
  } finally {
    fs.closeSync(fd);
    fs.rmSync(/*turbopackIgnore: true*/ LOCK_FILE, { force: true });
  }
}

/** Read-only snapshot. */
export function readDB(): DB {
  return load();
}

/**
 * Mutate the DB inside `fn` and persist. Serialized across processes by a lock file;
 * the DB is re-read under the lock so concurrent writers don't overwrite each other.
 */
export function writeDB<T>(fn: (db: DB) => T): T {
  return withLock(() => {
    const db = load();
    try {
      const result = fn(db);
      persist(db);
      return result;
    } catch (e) {
      // Drop the half-mutated in-memory copy; the next read reloads the file.
      cache = null;
      cacheMtime = -1;
      throw e;
    }
  });
}

export function resetDB() {
  withLock(() => {
    cache = buildSeed();
    persist(cache);
  });
}

let idCounter = 0;
export function newId(prefix: string) {
  idCounter = (idCounter + 1) % 1000;
  return `${prefix}_${Date.now().toString(36)}${idCounter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
