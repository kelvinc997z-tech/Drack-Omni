import { SubNav } from "@/components/inventory/sub-nav";
import { requireAccess } from "@/lib/auth/access";

export default async function PurchasingLayout({ children }: { children: React.ReactNode }) {
  await requireAccess("inventory.adjust");
  return (
    <>
      <SubNav
        label="Menu pembelian"
        items={[
          { href: "/purchasing", label: "Purchase order" },
          { href: "/purchasing/restock", label: "Saran restock" },
          { href: "/purchasing/suppliers", label: "Pemasok" },
        ]}
      />
      {children}
    </>
  );
}
