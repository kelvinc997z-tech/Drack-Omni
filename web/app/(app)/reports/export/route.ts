import type { NextRequest } from "next/server";
import { getAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { getSession } from "@/lib/auth/session";
import { readDB } from "@/lib/db";
import { loadSnapshot } from "@/lib/store/snapshot";
import { ordersCsv, parseRange } from "@/lib/reports";

export async function GET(req: NextRequest) {
  if (!(await getSession())) return new Response("Unauthorized", { status: 401 });
  const access = await getAccess();
  if (!access || !can(access.role, "reports.view")) return new Response("Forbidden", { status: 403 });
  await loadSnapshot();
  const { from, to, fromKey, toKey } = parseRange(req.nextUrl.searchParams.get("from") ?? undefined, req.nextUrl.searchParams.get("to") ?? undefined);
  return new Response(ordersCsv(readDB(), from, to), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="pesanan_${fromKey}_${toKey}.csv"` },
  });
}
