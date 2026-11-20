import "server-only";
import { redirect } from "next/navigation";
import { can, normalizeRole, ROLE_LABEL, type Permission, type Role } from "./roles";
import { assertSession, getSession, requireSession, type Session } from "./session";
import { loadSnapshot } from "../store/snapshot";
import { withTenant } from "../tenant";
import { tenantExists } from "./tenants";
import { BUILT_IN_TENANT, DEMO_USER_ID, demoLoginEnabled, ENV_ADMIN_ID, envAdmin, loadUsers, userTenant } from "./users";

export type Access = { session: Session; role: Role; tenantId: string };

/**
 * The role that counts is the one in the user store, not the one in the cookie, so a role
 * change or deactivation takes effect on the next request instead of after the 7-day token.
 * Demo and env-admin accounts are Owner while they are still enabled, otherwise treated as deactivated. A user missing from the store (wiped disk,
 * test sessions) keeps the role signed into its token.
 *
 * Tenancy: the session's tenant must be the tenant of the account (built-in accounts have a fixed one)
 * and must exist; otherwise the session counts as deactivated, so a token never reaches other data.
 * Returns null for a deactivated account.
 */
export function resolveRole(session: Session): Role | null {
  const builtIn = BUILT_IN_TENANT[session.userId];
  if (builtIn && session.tenantId !== builtIn) return null;
  // Built-in accounts count only while they can still log in: a demo cookie stops working once a
  // real Owner exists (or in production), an env-admin cookie once ADMIN_EMAIL changes or is removed.
  if (session.userId === DEMO_USER_ID) return demoLoginEnabled() ? "owner" : null;
  if (session.userId === ENV_ADMIN_ID) return envAdmin()?.email === session.email ? "owner" : null;
  if (!tenantExists(session.tenantId)) return null;
  const user = loadUsers().find((u) => u.id === session.userId);
  if (!user) return session.role;
  if (userTenant(user) !== session.tenantId) return null;
  if (user.active === false) return null;
  return normalizeRole(user.role);
}

const ACCESS_DOCS = ["users", "tenants"] as const;

/** Current session and its live role, or null when signed out or deactivated. */
export async function getAccess(): Promise<Access | null> {
  const session = await getSession();
  if (!session) return null;
  await loadSnapshot([...ACCESS_DOCS]);
  const role = resolveRole(session);
  return role ? { session, role, tenantId: session.tenantId } : null;
}

/** For server actions and route handlers: throws when signed out, deactivated, or not allowed. */
export async function assertPermission(perm?: Permission): Promise<Access> {
  const session = await assertSession();
  await loadSnapshot([...ACCESS_DOCS]);
  const role = resolveRole(session);
  if (!role) throw new Error("Akun Anda dinonaktifkan. Hubungi Owner toko.");
  if (perm && !can(role, perm)) throw new Error(`Akses ditolak: peran ${ROLE_LABEL[role]} tidak boleh melakukan aksi ini`);
  return { session, role, tenantId: session.tenantId };
}

/** For pages and layouts: login when signed out, sign-out when deactivated, the forbidden page when not allowed. */
export async function requireAccess(perm?: Permission): Promise<Access> {
  const session = await requireSession();
  await loadSnapshot([...ACCESS_DOCS]);
  const role = resolveRole(session);
  if (!role) redirect("/logout?reason=nonaktif");
  if (perm && !can(role, perm)) redirect(`/akses-ditolak?perlu=${encodeURIComponent(perm)}`);
  return { session, role, tenantId: session.tenantId };
}

/**
 * Run `fn` in the signed session's tenant (lib/tenant.ts): every readDB()/writeDB()/mutate() inside it
 * touches that tenant's data only. Throws when signed out; the role is still checked by assertPermission
 * inside `fn`. Every server action and route handler that reads business data goes through this.
 */
export async function inSessionTenant<T>(fn: () => Promise<T>): Promise<T> {
  const session = await assertSession();
  return withTenant(session.tenantId, fn);
}
