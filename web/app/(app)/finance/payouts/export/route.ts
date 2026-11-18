import type { NextRequest } from "next/server";
import { getAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { readDB } from "@/lib/db";
import { loadSnapshot } from "@/lib/store/snapshot";
import { toCsv } from "@/lib/finance/csv";
import { filterPayoutRows, payoutRows, payoutsCsv } from "@/lib/finance/settlement";

export async function GET(req: NextRequest) {
  const access = await getAccess();
  if (!access) return new Response("Unauthorized", { status: 401 });
  if (!can(access.role, "finance.view")) return new Response("Forbidden", { status: 403 });
  await loadSnapshot();
  const sp = req.nextUrl.searchParams;
  const rows = filterPayoutRows(payoutRows(readDB()), { status: sp.get("status") ?? undefined, store: sp.get("store") ?? undefined, q: sp.get("q") ?? undefined });
  return new Response(toCsv(payoutsCsv(rows)), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="pencairan_${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
