import fs from "node:fs";
import path from "node:path";

/**
 * File backend helpers (next dev, tests, cPanel): a cross-process lock and an atomic JSON write.
 * Hosts like cPanel (Passenger) may run several Node processes for one app, so every
 * read-modify-write of a data file runs under the lock of that file.
 */
const LOCK_STALE_MS = 10_000;
const sleeper = new Int32Array(new SharedArrayBuffer(4));

function mtimeOf(file: string) {
  try {
    return fs.statSync(/*turbopackIgnore: true*/ file).mtimeMs;
  } catch {
    return -1;
  }
}

/** Run `fn` holding `<file>.lock` (created with O_EXCL); stale locks are broken after 10s. */
export function withFileLock<T>(file: string, fn: () => T): T {
  const lockFile = `${file}.lock`;
  fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(file), { recursive: true });
  const deadline = Date.now() + 5_000;
  let fd: number | null = null;
  while (fd === null) {
    try {
      fd = fs.openSync(/*turbopackIgnore: true*/ lockFile, "wx");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      if (Date.now() - mtimeOf(lockFile) > LOCK_STALE_MS) {
        fs.rmSync(/*turbopackIgnore: true*/ lockFile, { force: true });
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
    fs.rmSync(/*turbopackIgnore: true*/ lockFile, { force: true });
  }
}

/** Write JSON through a temp file and a rename, so readers never see a half-written file. */
export function writeJsonAtomic(file: string, value: unknown, opts: { pretty?: boolean; mode?: number } = {}) {
  fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  fs.writeFileSync(/*turbopackIgnore: true*/ tmp, JSON.stringify(value, null, opts.pretty ? 2 : undefined), opts.mode ? { mode: opts.mode } : undefined);
  fs.renameSync(/*turbopackIgnore: true*/ tmp, /*turbopackIgnore: true*/ file);
}

/** Parsed JSON file, or `fallback` when it does not exist (other errors throw: never treat a corrupt file as empty). */
export function readJsonFile<T>(file: string, fallback: T): T {
  let text: string;
  try {
    text = fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw e;
  }
  return JSON.parse(text) as T;
}
