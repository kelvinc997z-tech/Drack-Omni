import "server-only";
import fs from "node:fs";
import path from "node:path";
import { buildSeed } from "./seed";
import { discardSnapshot, markDirty, snapshotDoc } from "./store/snapshot";
import type { DB } from "./types";

/**
 * On Cloudflare (D1 binding present) readDB/writeDB work on the request's snapshot instead of the
 * file: see lib/store/snapshot.ts. Everything below about files applies to the file backend only.
 *
 * Minimal JSON-file database. Fine for one small shop on one server (VPS or cPanel);
 * swap for Postgres/MySQL (e.g. via Prisma or Drizzle) when traffic or team size grows.
 */
const DATA_FILE = process.env.ERP_DATA_FILE ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "db.json");

let cache: DB | null = null;
let cacheMtime = "";

function mtimeOf(file: string) {
  try {
    return fs.statSync(/*turbopackIgnore: true*/ file).mtimeMs;
  } catch {
    return -1;
  }
}

/**
 * Version of the data file: every write renames a new file into place, so the inode changes
 * even when two writes land within the filesystem's mtime resolution.
 */
function versionOf(file: string) {
  try {
    const st = fs.statSync(/*turbopackIgnore: true*/ file);
    return `${st.ino}:${st.mtimeMs}:${st.size}`;
  } catch {
    return "";
  }
}

/**
 * Load the DB, re-reading the file when another process changed it.
 * Hosts like cPanel (Passenger) may run several Node processes for one app,
 * so an in-memory copy alone would go stale.
 */
function load(): DB {
  const version = versionOf(DATA_FILE);
  if (cache && version && version === cacheMtime) return cache;
  let text: string;
  try {
    text = fs.readFileSync(/*turbopackIgnore: true*/ DATA_FILE, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    // First run: seed demo data. Never overwrite a file that exists but cannot be read or parsed
    // (that would replace real data with the demo seed); fail loudly instead.
    seedIfMissing();
    return load();
  }
  cache = JSON.parse(text) as DB;
  cacheMtime = version;
  return cache;
}

/** Create the data file with the seed unless another process created it first (link fails on EEXIST). */
function seedIfMissing() {
  fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(DATA_FILE), { recursive: true });
  const tmp = `${DATA_FILE}.${process.pid}.seed.tmp`;
  fs.writeFileSync(/*turbopackIgnore: true*/ tmp, JSON.stringify(buildSeed()));
  try {
    fs.linkSync(/*turbopackIgnore: true*/ tmp, /*turbopackIgnore: true*/ DATA_FILE);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
  } finally {
    fs.rmSync(/*turbopackIgnore: true*/ tmp, { force: true });
  }
}

function persist(db: DB) {
  fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(DATA_FILE), { recursive: true });
  const tmp = `${DATA_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(/*turbopackIgnore: true*/ tmp, JSON.stringify(db));
  fs.renameSync(/*turbopackIgnore: true*/ tmp, /*turbopackIgnore: true*/ DATA_FILE);
  cacheMtime = versionOf(DATA_FILE);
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
  return snapshotDoc<DB>("db")?.value ?? load();
}

/**
 * Mutate the DB inside `fn` and persist. Serialized across processes by a lock file;
 * the DB is re-read under the lock so concurrent writers don't overwrite each other.
 */
export function writeDB<T>(fn: (db: DB) => T): T {
  const snap = snapshotDoc<DB>("db");
  if (snap) {
    markDirty("db");
    try {
      return fn(snap.value);
    } catch (e) {
      // The snapshot may be half-changed; mutate() reloads it and saves nothing.
      discardSnapshot();
      throw e;
    }
  }
  return withLock(() => {
    const db = load();
    try {
      const result = fn(db);
      persist(db);
      return result;
    } catch (e) {
      // Drop the half-mutated in-memory copy; the next read reloads the file.
      cache = null;
      cacheMtime = "";
      throw e;
    }
  });
}

export function resetDB() {
  if (snapshotDoc<DB>("db")) return markDirty("db", buildSeed());
  withLock(() => {
    cache = buildSeed();
    persist(cache);
  });
}

let idCounter = 0;
export function newId(prefix: string) {
  idCounter = (idCounter + 1) % 1000;
  // pid + random suffix keep ids unique when several processes (Passenger workers) create records in the same ms.
  return `${prefix}_${Date.now().toString(36)}${idCounter.toString(36)}${(process.pid ?? 0).toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
