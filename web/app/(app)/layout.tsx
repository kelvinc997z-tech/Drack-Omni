import { MobileNav, SectionNav, type NavCounts } from "@/components/sidebar";
import { CommandPalette, TopBar } from "@/components/top-bar";
import { pendingFor } from "@/lib/approvals";
import { requireAccess } from "@/lib/auth/access";
import { businessNameOf } from "@/lib/auth/tenants";
import { getDB } from "@/lib/data";
import { MARKETPLACE_MODE } from "@/lib/marketplaces";

const TODAY = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Proxy already redirects signed-out visitors; this is the authoritative check.
  // requireAccess also signs out deactivated accounts; the role is read live from the user store.
  const { session, role, tenantId } = await requireAccess();
  const user = { name: session.name, email: session.email, role, business: businessNameOf(tenantId) };
  const db = await getDB();
  // Work-queue counts shown on the nav so staff see pending work from any screen.
  const counts: NavCounts = {
    toProcess: db.orders.filter((o) => o.status === "to_process").length,
    unmapped: db.listings.filter((l) => !l.sku).length,
    // POs this user may approve (0 when approvals are off or the role cannot approve).
    approvals: pendingFor(db, { userId: session.userId, name: session.name, role }),
  };
  // Formatted on the server (Jakarta time) so the client renders the same string.
  const today = TODAY.format(new Date());
  return (
    <div className="min-h-dvh">
      <a href="#konten" className="sr-only-focusable fixed top-2 left-2 z-50 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-on-primary">
        Lewati ke konten
      </a>
      <TopBar today={today} mode={MARKETPLACE_MODE} counts={counts} user={user} />
      <div className="mx-auto w-full max-w-[1520px] min-w-0 px-4 md:px-6 lg:px-8 print:max-w-none print:px-0">
        <main id="konten" tabIndex={-1} className="min-w-0 pt-5 pb-28 outline-none md:pt-7 md:pb-14 print:p-0">
          <SectionNav role={role} />
          {children}
        </main>
      </div>
      <MobileNav mode={MARKETPLACE_MODE} counts={counts} user={user} />
      <CommandPalette role={role} />
    </div>
  );
}
