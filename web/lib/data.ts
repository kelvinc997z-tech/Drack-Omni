import "server-only";
import { headers } from "next/headers";
import { connection } from "next/server";
import { requireAccess } from "./auth/access";
import { permissionForPath } from "./auth/roles";
import { readDB } from "./db";
import { loadSnapshot } from "./store/snapshot";
import { withTenant } from "./tenant";

/** Request header set by proxy.ts with the requested pathname (overwrites any client value). */
export const PATH_HEADER = "x-drack-path";

/**
 * Load the DB for a request (opts the page out of static prerendering).
 *
 * Also the data-access auth check: the session, the live role and the permission of the
 * requested path (PATH_PERMISSION) are verified before any data is returned. Layout checks
 * alone are not enough: layouts are skipped on client navigations and a page segment can be
 * requested without its layout.
 *
 * Returns the data of the session's tenant only (lib/tenant.ts).
 */
export async function getDB() {
  await connection();
  const path = (await headers()).get(PATH_HEADER);
  const { tenantId } = await requireAccess((path && permissionForPath(path)) || undefined);
  return loadTenantDB(tenantId);
}

/** The data of one tenant, for route handlers that checked access themselves (pass access.tenantId). */
export function loadTenantDB(tenantId: string) {
  return withTenant(tenantId, async () => {
    await loadSnapshot();
    return readDB();
  });
}
