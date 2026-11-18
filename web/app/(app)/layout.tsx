import { MobileNav, SectionNav, Sidebar, type NavCounts } from "@/components/sidebar";
import { CommandPalette, TopBar } from "@/components/top-bar";
import { requireAccess } from "@/lib/auth/access";
import { getDB } from "@/lib/data";
import { MARKETPLACE_MODE } from "@/lib/marketplaces";

const TODAY = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Jakarta" });

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Proxy already redirects signed-out visitors; this is the authoritative check.
  // requireAccess also signs out deactivated accounts; the role is read live from the user store.
  const { session, role } = await requireAccess();
  const user = { name: session.name, email: session.email, role };
  const db = await getDB();
  // Work-queue counts shown on the nav so staff see pending work from any screen.
  const counts: NavCounts = {
    toProcess: db.orders.filter((o) => o.status === "to_process").length,
    unmapped: db.listings.filter((l) => !l.sku).length,
  };
  // Formatted on the server (Jakarta time) so the client renders the same string.
  const today = TODAY.format(new Date());
  return (
    <div className="min-h-dvh md:pl-[104px] print:pl-0">
      <a href="#konten" className="sr-only-focusable fixed top-2 left-2 z-50 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-primary">
        Lewati ke konten
      </a>
      <Sidebar counts={counts} role={role} />
      <div className="mx-auto flex w-full max-w-[1600px] min-w-0 flex-col px-4 md:pr-6 md:pl-0 lg:pr-8 print:max-w-none print:px-0">
        <TopBar today={today} mode={MARKETPLACE_MODE} counts={counts} user={user} />
        <main id="konten" tabIndex={-1} className="min-w-0 flex-1 pt-5 pb-32 outline-none md:pt-7 md:pb-12 print:p-0">
          <SectionNav role={role} />
          {children}
        </main>
      </div>
      <MobileNav mode={MARKETPLACE_MODE} counts={counts} user={user} />
      <CommandPalette role={role} />
    </div>
  );
}
