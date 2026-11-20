import { LandingPage } from "@/components/landing/landing-page";
import { landingMetadata, landingViewport } from "@/components/landing/metadata";

export const metadata = landingMetadata("id");
export const viewport = landingViewport;

export default function Page() {
  return <LandingPage lang="id" />;
}
