import { MobileNav, Sidebar, type NavCounts } from "@/components/sidebar";
import { requireSession } from "@/lib/auth/session";
import { getDB } from "@/lib/data";
import { MARKETPLACE_MODE } from "@/lib/marketplaces";

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Proxy already redirects signed-out visitors; this is the authoritative check.
  const session = await requireSession();
  const user = { name: session.name, email: session.email };
  const db = await getDB();
  // Work-queue counts shown on the nav so staff see pending work from any screen.
  const counts: NavCounts = {
    toProcess: db.orders.filter((o) => o.status === "to_process").length,
    unmapped: db.listings.filter((l) => !l.sku).length,
  };
  return (
    <div className="flex min-h-dvh">
      <a href="#konten" className="sr-only-focusable fixed top-2 left-2 z-50 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-on-primary">
        Lewati ke konten
      </a>
      <Sidebar mode={MARKETPLACE_MODE} counts={counts} user={user} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileNav mode={MARKETPLACE_MODE} counts={counts} user={user} />
        <main id="konten" tabIndex={-1} className="mx-auto w-full max-w-[1600px] min-w-0 flex-1 px-4 pt-5 pb-28 outline-none md:px-6 md:pt-6 md:pb-10 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
