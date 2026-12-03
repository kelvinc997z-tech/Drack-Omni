import { getAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { loadTenantDB } from "@/lib/data";
import { payrollCsv } from "@/lib/team/payroll";

/** Payroll CSV (one row per employee, totals row). Owner/Admin only, session tenant only. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getAccess();
  if (!access) return new Response("Unauthorized", { status: 401 });
  if (!can(access.role, "team.manage")) return new Response("Forbidden", { status: 403 });
  const { id } = await params;
  const db = await loadTenantDB(access.tenantId);
  const run = db.team?.payrollRuns?.find((r) => r.id === id);
  if (!run) return new Response("Not found", { status: 404 });
  return new Response(payrollCsv(run), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="gaji-${run.period}_${run.number}.csv"` },
  });
}
