import { getAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { loadTenantDB } from "@/lib/data";
import { customersCsv } from "@/lib/sales/customers";

/** Customers CSV for the session's tenant. Roles without customer access get nothing. */
export async function GET() {
  const access = await getAccess();
  if (!access) return new Response("Unauthorized", { status: 401 });
  if (!can(access.role, "customers.view")) return new Response("Forbidden", { status: 403 });
  const db = await loadTenantDB(access.tenantId);
  return new Response(customersCsv(db, new Date(), { full: true }), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="pelanggan_${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
