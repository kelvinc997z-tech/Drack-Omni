import { requireAccess } from "@/lib/auth/access";

// Every finance page and its CSV routes re-check finance.view themselves; this guards the shell.
export default async function FinanceLayout({ children }: { children: React.ReactNode }) {
  await requireAccess("finance.view");
  return children;
}
