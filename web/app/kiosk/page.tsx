import Link from "next/link";
import { Kiosk, type KioskEmployee } from "@/components/team/kiosk";
import { requireAccess } from "@/lib/auth/access";
import { can } from "@/lib/auth/roles";
import { businessNameOf } from "@/lib/auth/tenants";
import { getDB } from "@/lib/data";
import { KIND_LABEL, todayStatus } from "@/lib/team/attendance";
import { DEMO_PIN } from "@/lib/team/seed";
import { readTeam } from "@/lib/team/store";
import { jktTime } from "@/lib/team/time";
import { DEMO_TENANT } from "@/lib/tenant";

export const metadata = { title: "Kiosk absensi | Drack Omni" };

/**
 * Shared warehouse tablet (outside the app shell, no navigation): any signed-in account with
 * team.attendance can open it. Shows names, positions and today's status only, never pay data.
 * Recommended: sign the tablet in with a dedicated Gudang or CS account, not the Owner's.
 */
export default async function KioskPage() {
  const { role, tenantId } = await requireAccess("team.attendance");
  const db = await getDB();
  const team = readTeam(db);
  const now = new Date().getTime();
  const employees: KioskEmployee[] = team.employees
    .filter((e) => e.active)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((e) => {
      const s = todayStatus(team, e, now);
      const status =
        s.state === "in" ? `Masuk ${jktTime(s.entry.clockIn!)}` : s.state === "out" ? `Pulang ${jktTime(s.entry.clockOut!)}` : s.state === "leave" ? KIND_LABEL[s.entry.kind] : s.state === "forgotten" ? "Belum absen pulang kemarin" : "Belum absen";
      const tone = s.state === "in" ? "in" : s.state === "out" ? "out" : s.state === "leave" ? "leave" : s.state === "forgotten" ? "warn" : "none";
      return { id: e.id, name: e.name, position: e.position, hasPin: !!e.pinHash, status, tone };
    });
  return (
    <div className="min-h-dvh">
      <Kiosk employees={employees} business={businessNameOf(tenantId) || db.settings.businessName || "Drack Omni"} initialTime={new Date(now).toISOString()} demoPin={tenantId === DEMO_TENANT ? DEMO_PIN : undefined} />
      <p className="pb-6 text-center text-sm">
        <Link href={can(role, "team.manage") ? "/team/attendance" : "/dashboard"} className="inline-flex min-h-11 items-center px-3 text-muted underline hover:text-fg">Keluar dari kiosk</Link>
      </p>
    </div>
  );
}
