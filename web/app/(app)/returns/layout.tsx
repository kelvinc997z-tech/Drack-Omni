import { requireAccess } from "@/lib/auth/access";

export default async function ReturnsLayout({ children }: { children: React.ReactNode }) {
  await requireAccess("returns.view");
  return children;
}
