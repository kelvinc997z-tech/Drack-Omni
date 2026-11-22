import { getAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { loadTenantDB } from "@/lib/data";
import { payablesCsv, payablesSummary } from "@/lib/inventory/payables";

/** Payables CSV: every PO with money owed, a DP, or a refund due. Finance roles only, session tenant only. */
export async function GET() {
  const access = await getAccess();
  if (!access) return new Response("Unauthorized", { status: 401 });
  if (!can(access.role, "finance.view")) return new Response("Forbidden", { status: 403 });
  const db = await loadTenantDB(access.tenantId);
  const s = payablesSummary(db);
  const rows = [...s.rows].sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.po.number.localeCompare(b.po.number));
  return new Response(payablesCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="hutang-pemasok_${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
