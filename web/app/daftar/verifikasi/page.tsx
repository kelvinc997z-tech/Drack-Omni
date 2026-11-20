import type { Metadata } from "next";
import { VerifyStep } from "@/components/auth/flow-pages";

export const metadata: Metadata = { title: "Verifikasi email | Drack Omni" };

export default function Page() {
  return <VerifyStep purpose="register" />;
}
