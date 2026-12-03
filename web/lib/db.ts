import "server-only";
import fs from "node:fs";
import path from "node:path";
import { buildEmptyDB, buildSeed } from "./seed";
import { withFileLock, writeJsonAtomic } from "./store/file-lock";
import { discardSnapshot, markDirty, snapshotDoc } from "./store/snapshot";
import { currentTenant, DEMO_TENANT, isTenantId, PRIMARY_TENANT, tenantDocKey } from "./tenant";
import type { DB } from "./types";

/**
 * readDB/writeDB work on the data of the current tenant (lib/tenant.ts). On Cloudflare (D1 binding
 * present) that is the request's snapshot instead of a file: see lib/store/snapshot.ts. Everything below about files applies to the file backend only.
 *
 * Minimal JSON-file database. Fine for one small shop on one server (VPS or cPanel);
 * swap for Postgres/MySQL (e.g. via Prisma or Drizzle) when traffic or team size grows.
 */
const DATA_FILE = process.env.ERP_DATA_FILE ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "db.json");

/**
 * Data file of a tenant: tenant #1 keeps the legacy file (ERP_DATA_FILE, data/db.json), so existing data
 * never moves; every other tenant gets tenants/<id>.json next to it.
 */
export function tenantDataFile(tenantId: string) {
  if (!isTenantId(tenantId)) throw new Error("ID bisnis tidak valid");
  return tenantId === PRIMARY_TENANT ? DATA_FILE : path.join(/*turbopackIgnore: true*/ path.dirname(DATA_FILE), "tenants", `${tenantId}.json`);
}

/** Seed for a tenant whose file does not exist yet: demo data for tenant #1 and the demo tenant, empty otherwise. */
const seedOf = (tenantId: string) => (tenantId === PRIMARY_TENANT || tenantId === DEMO_TENANT ? buildSeed(undefined, { tenantId }) : buildEmptyDB());

/** In-memory copy per data file, with the file version it was read at. */
const caches = new Map<string, { db: DB; version: string }>();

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
 * Load a tenant's DB, re-reading the file when another process changed it.
 * Hosts like cPanel (Passenger) may run several Node processes for one app,
 * so an in-memory copy alone would go stale.
 */
function load(tenantId: string): DB {
  const file = tenantDataFile(tenantId);
  const version = versionOf(file);
  const cached = caches.get(file);
  if (cached && version && version === cached.version) return cached.db;
  let text: string;
  try {
    text = fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    // First run: seed. Never overwrite a file that exists but cannot be read or parsed
    // (that would replace real data with the seed); fail loudly instead.
    seedIfMissing(file, seedOf(tenantId));
    return load(tenantId);
  }
  const db = JSON.parse(text) as DB;
  caches.set(file, { db, version });
  return db;
}

/** Create the data file with the seed unless another process created it first (link fails on EEXIST). */
function seedIfMissing(file: string, seed: DB) {
  fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.seed.tmp`;
  fs.writeFileSync(/*turbopackIgnore: true*/ tmp, JSON.stringify(seed));
  try {
    fs.linkSync(/*turbopackIgnore: true*/ tmp, /*turbopackIgnore: true*/ file);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
  } finally {
    fs.rmSync(/*turbopackIgnore: true*/ tmp, { force: true });
  }
}

function persist(file: string, db: DB) {
  writeJsonAtomic(file, db);
  caches.set(file, { db, version: versionOf(file) });
}

/** File backend: create a new tenant's data file (registration). No-op when it exists. */
export function createTenantDataFile(tenantId: string, db: DB) {
  seedIfMissing(tenantDataFile(tenantId), db);
}

/** Read-only snapshot of the current tenant's data (lib/tenant.ts). */
export function readDB(): DB {
  const tenant = currentTenant();
  return snapshotDoc<DB>(tenantDocKey(tenant))?.value ?? load(tenant);
}

/**
 * Mutate the current tenant's DB inside `fn` and persist. Serialized across processes by a lock file;
 * the DB is re-read under the lock so concurrent writers don't overwrite each other.
 */
export function writeDB<T>(fn: (db: DB) => T): T {
  const tenant = currentTenant();
  const key = tenantDocKey(tenant);
  const snap = snapshotDoc<DB>(key);
  if (snap) {
    markDirty(key);
    try {
      return fn(snap.value);
    } catch (e) {
      // The snapshot may be half-changed; mutate() reloads it and saves nothing.
      discardSnapshot();
      throw e;
    }
  }
  const file = tenantDataFile(tenant);
  return withFileLock(file, () => {
    const db = load(tenant);
    try {
      const result = fn(db);
      persist(file, db);
      return result;
    } catch (e) {
      // Drop the half-mutated in-memory copy; the next read reloads the file.
      caches.delete(file);
      throw e;
    }
  });
}

/** Replace the current tenant's data with the demo seed ("Reset data demo", tests). */
export function resetDB() {
  const tenant = currentTenant();
  const key = tenantDocKey(tenant);
  if (snapshotDoc<DB>(key)) return markDirty(key, buildSeed(undefined, { tenantId: tenant }));
  const file = tenantDataFile(tenant);
  withFileLock(file, () => persist(file, buildSeed(undefined, { tenantId: tenant })));
}

let idCounter = 0;
export function newId(prefix: string) {
  idCounter = (idCounter + 1) % 1000;
  // pid + random suffix keep ids unique when several processes (Passenger workers) create records in the same ms.
  return `${prefix}_${Date.now().toString(36)}${idCounter.toString(36)}${(process.pid ?? 0).toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
