import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Tenancy: every user belongs to one tenant ("bisnis") and every tenant has its own ERP document
 * (stores, orders, products, stock, settings...). The business logic reads and writes synchronously
 * through readDB()/writeDB(); which tenant's document they touch is decided here, by the tenant the
 * current request runs in.
 *
 * Entry points (getDB(), guarded(), the action runners, route handlers, cron) resolve the tenant from
 * the signed session cookie and run their work inside withTenant(). Code that reads data outside a
 * tenant fails loudly (currentTenant() throws) instead of falling back to some tenant's data.
 */

/** Tenant #1: the business that existed before tenancy. It keeps the legacy storage (D1 row `db`, file data/db.json). */
export const PRIMARY_TENANT = "t1";
/** The demo account's own tenant, filled with demo data (never shares data with a real business). */
export const DEMO_TENANT = "demo";

const TENANT_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;

export function isTenantId(v: unknown): v is string {
  return typeof v === "string" && TENANT_ID_RE.test(v);
}

// Shared through globalThis so duplicated module copies (route bundles) see one context.
const TENANT_ALS = Symbol.for("drack-omni.tenant-scope");
const TEST_FALLBACK = Symbol.for("drack-omni.test-tenant");
const g = globalThis as unknown as Record<symbol, unknown>;
const als = (g[TENANT_ALS] ??= new AsyncLocalStorage<string>()) as AsyncLocalStorage<string>;

/** Run `fn` with `tenantId` as the current tenant (it and everything it awaits). */
export function withTenant<T>(tenantId: string, fn: () => T): T {
  if (!isTenantId(tenantId)) throw new Error("ID bisnis tidak valid");
  return als.run(tenantId, fn);
}

/**
 * Tests only: the tenant used when no withTenant() is active, so unit tests can call lib functions
 * directly (tests/setup.ts sets it to tenant #1). Ignored outside Vitest. Pass null to turn it off,
 * which is what the isolation tests do to prove every entry point sets the tenant itself.
 */
export function setFallbackTenantForTests(tenantId: string | null) {
  g[TEST_FALLBACK] = tenantId ?? undefined;
}

/** The current tenant, or null outside any tenant context. */
export function tenantOrNull(): string | null {
  const own = als.getStore();
  if (own) return own;
  const fallback = g[TEST_FALLBACK];
  return process.env.VITEST && typeof fallback === "string" ? fallback : null;
}

/** The current tenant; throws when data is touched outside a tenant context. */
export function currentTenant(): string {
  const t = tenantOrNull();
  if (!t) throw new Error("Data bisnis dibaca di luar konteks tenant: entry point ini belum memanggil withTenant() (lib/tenant.ts)");
  return t;
}

/** D1 document key of a tenant's ERP data. Tenant #1 keeps the legacy row, so existing data never has to move. */
export function tenantDocKey(tenantId: string): "db" | `db:${string}` {
  if (!isTenantId(tenantId)) throw new Error("ID bisnis tidak valid");
  return tenantId === PRIMARY_TENANT ? "db" : `db:${tenantId}`;
}

/** New random tenant id (lowercase, safe as a D1 key suffix and as a file name). */
export function newTenantId() {
  return `b${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

/** A business in the tenant registry (D1 row `tenants`, file data/tenants.json). */
export type Tenant = {
  id: string;
  name: string;
  createdAt: string;
  /** Set when a store is connected through OAuth: the cron sync only visits tenants with this flag. */
  liveStores?: boolean;
};

export const DEFAULT_BUSINESS_NAME = "Drack Omni";
export const DEMO_BUSINESS_NAME = "Bisnis Demo";

/**
 * The registry as it is before anyone registered: tenant #1 only, named after the legacy data's business
 * name. Created on first load from the legacy document, so the migration needs no step and is idempotent.
 */
export function legacyTenants(legacy: { settings?: { businessName?: string }; stores?: { accessToken?: string }[] } | null | undefined): Tenant[] {
  return [
    {
      id: PRIMARY_TENANT,
      name: legacy?.settings?.businessName?.trim() || DEFAULT_BUSINESS_NAME,
      createdAt: new Date(0).toISOString(),
      ...(legacy?.stores?.some((s) => s.accessToken) ? { liveStores: true } : {}),
    },
  ];
}
