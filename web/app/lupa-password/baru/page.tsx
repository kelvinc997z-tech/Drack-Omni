import type { Metadata } from "next";
import { ResetFinish } from "@/components/auth/flow-pages";

export const metadata: Metadata = { title: "Password baru | Drack Omni" };

export default function Page() {
  return <ResetFinish />;
}
