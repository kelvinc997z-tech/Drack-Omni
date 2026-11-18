import { requireAccess } from "@/lib/auth/access";

export default async function StocktakeLayout({ children }: { children: React.ReactNode }) {
  await requireAccess("inventory.adjust");
  return children;
}
