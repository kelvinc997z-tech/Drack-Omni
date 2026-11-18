import { requireAccess } from "@/lib/auth/access";

export default async function PurchasingLayout({ children }: { children: React.ReactNode }) {
  await requireAccess("inventory.adjust");
  return children;
}
