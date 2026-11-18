import { requireAccess } from "@/lib/auth/access";

export default async function PackingLayout({ children }: { children: React.ReactNode }) {
  await requireAccess("orders.process");
  return children;
}
