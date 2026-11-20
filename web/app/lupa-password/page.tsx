import type { Metadata } from "next";
import { ResetStart } from "@/components/auth/flow-pages";

export const metadata: Metadata = { title: "Lupa password | Drack Omni" };

export default function Page() {
  return <ResetStart />;
}
