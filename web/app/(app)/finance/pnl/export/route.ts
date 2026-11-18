import type { NextRequest } from "next/server";
import { getAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { readDB } from "@/lib/db";
import { loadSnapshot } from "@/lib/store/snapshot";
import { buildPnl, pnlCsv } from "@/lib/finance/pnl";
import { parseRange } from "@/lib/reports";

export async function GET(req: NextRequest) {
  const access = await getAccess();
  if (!access) return new Response("Unauthorized", { status: 401 });
  if (!can(access.role, "finance.view")) return new Response("Forbidden", { status: 403 });
  await loadSnapshot();
  const { from, to, fromKey, toKey } = parseRange(req.nextUrl.searchParams.get("from") ?? undefined, req.nextUrl.searchParams.get("to") ?? undefined);
  return new Response(pnlCsv(buildPnl(readDB(), from, to), fromKey, toKey), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="laba-rugi_${fromKey}_${toKey}.csv"` },
  });
}
