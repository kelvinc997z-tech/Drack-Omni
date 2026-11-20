import type { Metadata } from "next";
import { RegisterStart } from "@/components/auth/flow-pages";

export const metadata: Metadata = { title: "Daftar | Drack Omni" };

export default function Page() {
  return <RegisterStart />;
}
