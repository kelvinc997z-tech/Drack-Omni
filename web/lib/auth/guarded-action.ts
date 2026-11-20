import "server-only";
import { revalidatePath } from "next/cache";
import { assertPermission, inSessionTenant, type Access } from "./access";
import { mutate } from "../store/snapshot";
import type { Permission } from "./roles";

export type GuardedResult = { ok: boolean; message: string; id?: string } | null;

/**
 * Like run() in app/actions.ts, plus a permission check: the session, the live role and the
 * permission are verified before `fn` runs, so a forbidden call returns {ok:false} and writes nothing.
 */
export async function guarded(perm: Permission, fn: (access: Access) => Promise<string | { message: string; id?: string }> | string | { message: string; id?: string }): Promise<GuardedResult> {
  try {
    // mutate(): on Cloudflare D1, loads fresh data and saves the changes (lib/store/snapshot.ts).
    // inSessionTenant(): every read and write inside runs on the session's tenant (lib/tenant.ts).
    const r = await inSessionTenant(() => mutate(async () => fn(await assertPermission(perm))));
    revalidatePath("/", "layout");
    return typeof r === "string" ? { ok: true, message: r } : { ok: true, ...r };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

export const field = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Whole rupiah from a form field; accepts "150.000" and "150000". */
export function rupiahField(f: FormData, k: string, label: string) {
  const raw = field(f, k).replace(/[.\s]/g, "").replace(/^Rp/i, "");
  const n = Number(raw);
  if (!raw || !Number.isSafeInteger(n) || n < 0) throw new Error(`${label} tidak valid`);
  return n;
}
