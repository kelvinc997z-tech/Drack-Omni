import type { Metadata } from "next";
import { RegisterFinish } from "@/components/auth/flow-pages";

export const metadata: Metadata = { title: "Lengkapi akun | Drack Omni" };

export default function Page() {
  return <RegisterFinish />;
}
