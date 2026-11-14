import "server-only";
import fs from "node:fs";
import path from "node:path";
import { buildSeed } from "./seed";
import type { DB } from "./types";

/**
 * Minimal JSON-file database. Good enough for a single-instance MVP;
 * swap for Postgres/MySQL (e.g. via Prisma or Drizzle) for production.
 */
const DATA_FILE = process.env.ERP_DATA_FILE ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "db.json");

let cache: DB | null = null;

function load(): DB {
  if (cache) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ DATA_FILE, "utf8")) as DB;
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
}

/** Read-only snapshot. */
export function readDB(): DB {
  return load();
}

/** Mutate the DB inside `fn` and persist. Calls are serialized (Node is single-threaded and fn is sync). */
export function writeDB<T>(fn: (db: DB) => T): T {
  const db = load();
  const result = fn(db);
  persist(db);
  return result;
}

export function resetDB() {
  cache = buildSeed();
  persist(cache);
}

let idCounter = 0;
export function newId(prefix: string) {
  idCounter = (idCounter + 1) % 1000;
  return `${prefix}_${Date.now().toString(36)}${idCounter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
