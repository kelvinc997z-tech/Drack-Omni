import type { NextRequest } from "next/server";
import { getAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { loadTenantDB } from "@/lib/data";
import { taxCsv, taxReport } from "@/lib/sales/tax";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** PPN recap CSV for a period (bantuan rekap), session tenant only, Owner/Admin. */
export async function GET(req: NextRequest) {
  const access = await getAccess();
  if (!access) return new Response("Unauthorized", { status: 401 });
  if (!can(access.role, "tax.view")) return new Response("Forbidden", { status: 403 });
  const from = req.nextUrl.searchParams.get("from") ?? "";
  const to = req.nextUrl.searchParams.get("to") ?? "";
  if (!DATE.test(from) || !DATE.test(to)) return new Response("Periode tidak valid", { status: 400 });
  const db = await loadTenantDB(access.tenantId);
  return new Response(taxCsv(taxReport(db, from, to), from, to), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="rekap-ppn_${from}_${to}.csv"` },
  });
}
