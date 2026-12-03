import { AsyncLocalStorage } from "node:async_hooks";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { buildEmptyDB, buildSeed } from "../seed";
import { DEMO_TENANT, legacyTenants, PRIMARY_TENANT, tenantDocKey, tenantOrNull } from "../tenant";
import { d1Store, type D1Like, type DocKey, type DocStore } from "./d1";

/**
 * Request-scoped snapshot of the stored documents, for hosts without a persistent disk (Cloudflare D1).
 *
 * The business logic reads and writes synchronously (readDB/writeDB in lib/db.ts, loadUsers/saveUsers
 * in lib/auth/users.ts). On D1 every entry point first loads the documents asynchronously into a scope
 * that lives as long as the request (`loadSnapshot`), and every mutation runs inside `mutate`, which
 * saves the changed documents at the end with optimistic concurrency (version column) and re-runs the
 * mutation once when another request saved in between.
 *
 * Documents: `users` (all accounts), `tenants` (the business registry) and one ERP document per tenant
 * (`db` for tenant #1, `db:<tenantId>` for the others, see lib/tenant.ts). A request loads the shared
 * documents plus the document of the tenant it runs in (withTenant), never another tenant's.
 *
 * Without a D1 binding (next dev, tests, cPanel) there is no remote store: every function here is a
 * pass-through and lib/db.ts keeps using the JSON files.
 */

type Doc = { value: unknown; version: number; dirty: boolean };
type Scope = { docs: Map<DocKey, Doc>; writable: boolean; afterCommit?: (() => Promise<unknown>)[] };

/** The documents a request in the current tenant works with (only the shared ones outside a tenant). */
function requestKeys(): DocKey[] {
  const tenant = tenantOrNull();
  return tenant ? ["users", "tenants", tenantDocKey(tenant)] : ["users", "tenants"];
}

/**
 * Content of a document that does not exist yet. Tenant #1 and the demo tenant start with demo data (as
 * the single-business app did); a registered tenant's document is created at registration, and if it is
 * ever missing it comes back empty, never with demo data. The registry starts as tenant #1 only, named
 * after the legacy document: that is the whole data migration (lib/tenant.ts, legacyTenants).
 */
async function seedFor(store: DocStore, key: DocKey): Promise<unknown> {
  if (key === "users") return [];
  if (key === "tenants") {
    const legacy = (await store.load([tenantDocKey(PRIMARY_TENANT)])).get(tenantDocKey(PRIMARY_TENANT))?.value as Parameters<typeof legacyTenants>[0];
    return legacyTenants(legacy);
  }
  if (key === tenantDocKey(PRIMARY_TENANT)) return buildSeed(undefined, { tenantId: PRIMARY_TENANT });
  if (key === tenantDocKey(DEMO_TENANT)) return buildSeed(undefined, { tenantId: DEMO_TENANT });
  return buildEmptyDB();
}

export const CONFLICT_MESSAGE = "Data baru saja diubah oleh pengguna lain. Muat ulang halaman lalu coba lagi.";

// Shared through globalThis so duplicated module copies (route bundles) still see one scope.
const SCOPE_ALS = Symbol.for("drack-omni.snapshot-scope");
const REQUEST_SCOPES = Symbol.for("drack-omni.request-scopes");
const g = globalThis as unknown as Record<symbol, unknown>;
const als = (g[SCOPE_ALS] ??= new AsyncLocalStorage<Scope>()) as AsyncLocalStorage<Scope>;
/** On Cloudflare, scopes keyed by the per-request context object the adapter creates for each fetch. */
const requestScopes = (g[REQUEST_SCOPES] ??= new WeakMap<object, Scope>()) as WeakMap<object, Scope>;

let storeOverride: DocStore | null | undefined;

/** Tests: use this store instead of the D1 binding (null = file mode). */
export function setRemoteStoreForTests(store: DocStore | null | undefined) {
  storeOverride = store;
}

function cloudflareContext(): { env?: Record<string, unknown> } | null {
  try {
    return getCloudflareContext() as unknown as { env?: Record<string, unknown> };
  } catch {
    // Not running in the Workers runtime (next dev, next start, tests).
    return null;
  }
}

/** The raw D1 binding when running on Cloudflare (tables other than `documents`, e.g. auth codes), else null. */
export function d1Binding(): D1Like | null {
  return (cloudflareContext()?.env?.DB as D1Like | undefined) ?? null;
}

/** The D1 document store when running on Cloudflare with the DB binding, else null (file backend). */
export function remoteStore(): DocStore | null {
  if (storeOverride !== undefined) return storeOverride;
  const db = cloudflareContext()?.env?.DB as D1Like | undefined;
  return db ? d1Store(db) : null;
}

export function usesRemoteStore() {
  return remoteStore() !== null;
}

function currentScope(): Scope | null {
  const own = als.getStore();
  if (own) return own;
  const ctx = cloudflareContext();
  if (!ctx) return null;
  let s = requestScopes.get(ctx);
  if (!s) requestScopes.set(ctx, (s = { docs: new Map(), writable: false }));
  return s;
}

/** Run `fn` in a fresh scope (tests, scripts; on Cloudflare each request already has one). */
export function withScope<T>(fn: () => T): T {
  return als.run({ docs: new Map(), writable: false }, fn);
}

async function fill(store: DocStore, scope: Scope, keys: DocKey[]) {
  let found = await store.load(keys);
  const missing = keys.filter((k) => !found.has(k));
  if (missing.length) {
    // First run on an empty database: seed, then read back whatever won the race.
    for (const k of missing) await store.insertIfMissing(k, await seedFor(store, k));
    found = new Map([...found, ...(await store.load(missing))]);
  }
  for (const k of keys) {
    const d = found.get(k);
    if (!d) throw new Error(`Dokumen "${k}" tidak ada di D1 setelah seeding`);
    scope.docs.set(k, { value: d.value, version: d.version, dirty: false });
  }
}

/**
 * Load the documents for this request (no-op when already loaded, or on the file backend).
 * Call at every entry point before any sync read: getDB(), lib/auth/access.ts, login, route handlers.
 */
export async function loadSnapshot(keys: DocKey[] = requestKeys()) {
  const store = remoteStore();
  if (!store) return;
  const scope = currentScope();
  if (!scope) throw new Error("loadSnapshot() dipanggil di luar request");
  const need = keys.filter((k) => !scope.docs.has(k));
  if (need.length) await fill(store, scope, need);
}

/** Sync access to a loaded document; undefined on the file backend. Throws when the entry point forgot loadSnapshot(). */
export function snapshotDoc<T>(key: DocKey): { value: T } | undefined {
  if (!remoteStore()) return undefined;
  const doc = currentScope()?.docs.get(key);
  if (!doc) throw new Error(`Data "${key}" dibaca sebelum dimuat: entry point ini belum memanggil loadSnapshot() / mutate() (lib/store/snapshot.ts)`);
  return doc as { value: T };
}

/** Record a change to a loaded document; only allowed inside mutate(). */
export function markDirty(key: DocKey, value?: unknown) {
  const scope = currentScope();
  const doc = scope?.docs.get(key);
  if (!scope || !doc) throw new Error(`Data "${key}" diubah sebelum dimuat`);
  if (!scope.writable) throw new Error(`Data "${key}" diubah di luar mutate(): perubahan ini tidak akan tersimpan (lib/store/snapshot.ts)`);
  if (value !== undefined) doc.value = value;
  doc.dirty = true;
}

/**
 * Run `task` once the current mutate() has saved, outside of it: for marketplace calls made from inside a
 * mutation (a stock push after a stock change). Inside mutate() on D1 the task is queued and true is
 * returned; it is dropped when the mutation throws, and runs only once even when the mutation is retried.
 * Elsewhere (file backend, outside a mutation) nothing is queued and false is returned: run it yourself.
 */
export function afterCommit(task: () => Promise<unknown>): boolean {
  if (!remoteStore()) return false;
  const scope = currentScope();
  if (!scope?.writable) return false;
  (scope.afterCommit ??= []).push(task);
  return true;
}

async function runAfterCommit(scope: Scope) {
  const tasks = scope.afterCommit ?? [];
  scope.afterCommit = [];
  for (const t of tasks) {
    try {
      await t();
    } catch (e) {
      console.error("[mutate] task after commit failed:", e);
    }
  }
}

/** Drop the loaded documents (after a failed mutation left a half-changed copy in memory). */
export function discardSnapshot() {
  currentScope()?.docs.clear();
}

/**
 * Run a mutation against fresh documents and save what it changed. On a version conflict the
 * mutation runs once more on reloaded data; a second conflict throws CONFLICT_MESSAGE.
 * Nothing is saved when `fn` throws. Pass-through on the file backend (writeDB locks the file itself).
 *
 * `fn` may run twice, so keep marketplace API calls out of it: fetch first, then apply the results in a
 * short mutate(), or queue the call with afterCommit().
 */
export async function mutate<T>(fn: () => Promise<T> | T): Promise<T> {
  const store = remoteStore();
  if (!store) return fn();
  const scope = currentScope();
  if (!scope) throw new Error("mutate() dipanggil di luar request");
  if (scope.writable) return fn();
  for (let attempt = 0; ; attempt++) {
    scope.docs.clear();
    scope.afterCommit = [];
    await fill(store, scope, requestKeys());
    scope.writable = true;
    let result: T;
    try {
      result = await fn();
    } catch (e) {
      scope.docs.clear();
      scope.afterCommit = [];
      throw e;
    } finally {
      scope.writable = false;
    }
    const dirty = [...scope.docs].filter(([, d]) => d.dirty);
    if (!dirty.length) {
      await runAfterCommit(scope);
      return result;
    }
    if (await store.save(dirty.map(([key, d]) => ({ key, value: d.value, expectedVersion: d.version })))) {
      for (const [, d] of dirty) {
        d.version++;
        d.dirty = false;
      }
      await runAfterCommit(scope);
      return result;
    }
    scope.docs.clear();
    if (attempt >= 1) throw new Error(CONFLICT_MESSAGE);
  }
}

/**
 * Create a document on D1 unless it exists (a new tenant's ERP document at registration). Returns false
 * on the file backend, where the caller writes the file itself.
 */
export async function createDocument(key: DocKey, value: unknown): Promise<boolean> {
  const store = remoteStore();
  if (!store) return false;
  await store.insertIfMissing(key, value);
  return true;
}
