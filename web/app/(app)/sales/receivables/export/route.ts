import { getAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { loadTenantDB } from "@/lib/data";
import { receivableRows, receivablesCsv } from "@/lib/sales/receivables";

/** Open receivables with aging, session tenant only, Owner/Admin. */
export async function GET() {
  const access = await getAccess();
  if (!access) return new Response("Unauthorized", { status: 401 });
  if (!can(access.role, "receivables.manage")) return new Response("Forbidden", { status: 403 });
  const db = await loadTenantDB(access.tenantId);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  return new Response(receivablesCsv(receivableRows(db, today)), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="piutang_${today}.csv"` },
  });
}
