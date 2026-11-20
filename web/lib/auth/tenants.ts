import "server-only";
import path from "node:path";
import { tenantDataFile } from "../db";
import { readJsonFile, withFileLock, writeJsonAtomic } from "../store/file-lock";
import { markDirty, snapshotDoc } from "../store/snapshot";
import { DEMO_BUSINESS_NAME, DEMO_TENANT, legacyTenants, PRIMARY_TENANT, type Tenant } from "../tenant";
import { USERS_FILE } from "./users";

/**
 * The tenant registry: D1 document `tenants`, or tenants.json next to the users file. Until the first
 * registration it holds tenant #1 only, derived from the legacy data (legacyTenants), so a database from
 * before tenancy becomes tenant #1 without a migration step. The demo tenant is built in, not listed.
 */
const TENANTS_FILE = process.env.TENANTS_FILE ?? path.join(/*turbopackIgnore: true*/ path.dirname(USERS_FILE), "tenants.json");

function legacy(): Tenant[] {
  try {
    return legacyTenants(readJsonFile(tenantDataFile(PRIMARY_TENANT), null));
  } catch {
    return legacyTenants(null);
  }
}

export function loadTenants(): Tenant[] {
  const snap = snapshotDoc<Tenant[]>("tenants");
  if (snap) return structuredClone(snap.value);
  return readJsonFile<Tenant[] | null>(TENANTS_FILE, null) ?? legacy();
}

function saveTenants(tenants: Tenant[]) {
  if (snapshotDoc<Tenant[]>("tenants")) return markDirty("tenants", tenants);
  writeJsonAtomic(TENANTS_FILE, tenants, { pretty: true, mode: 0o600 });
}

/** Read-modify-write of the registry (file lock on the file backend, version check inside mutate() on D1). */
export function updateTenants<T>(fn: (tenants: Tenant[]) => T): T {
  const run = () => {
    const tenants = loadTenants();
    const result = fn(tenants);
    saveTenants(tenants);
    return result;
  };
  return snapshotDoc<Tenant[]>("tenants") ? run() : withFileLock(TENANTS_FILE, run);
}

export function getTenant(id: string): Tenant | null {
  if (id === DEMO_TENANT) return { id, name: DEMO_BUSINESS_NAME, createdAt: new Date(0).toISOString() };
  return loadTenants().find((t) => t.id === id) ?? null;
}

export const tenantExists = (id: string) => getTenant(id) !== null;

export function businessNameOf(id: string) {
  return getTenant(id)?.name ?? "";
}

export function checkBusinessName(raw: string) {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length < 2) throw new Error("Nama bisnis minimal 2 karakter");
  if (name.length > 80) throw new Error("Nama bisnis maksimal 80 karakter");
  return name;
}

/** Rename a business in the registry (the name invoices print lives in the tenant's settings, kept in step by the caller). */
export function renameTenant(id: string, raw: string) {
  const name = checkBusinessName(raw);
  if (id === DEMO_TENANT) throw new Error("Nama bisnis demo tidak bisa diganti");
  return updateTenants((list) => {
    const t = list.find((x) => x.id === id);
    if (!t) throw new Error("Bisnis tidak ditemukan");
    t.name = name;
    return name;
  });
}

/** Flag read by the cron sync: only tenants with stores connected through OAuth are visited. */
export function setTenantLiveStores(id: string, live: boolean) {
  if (id === DEMO_TENANT) return;
  const t = loadTenants().find((x) => x.id === id);
  if (!t || !!t.liveStores === live) return;
  updateTenants((list) => {
    const row = list.find((x) => x.id === id);
    if (!row) return;
    if (live) row.liveStores = true;
    else delete row.liveStores;
  });
}
