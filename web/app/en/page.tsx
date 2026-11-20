import { LandingPage } from "@/components/landing/landing-page";
import { landingMetadata, landingViewport } from "@/components/landing/metadata";

// English landing page. The app, login and legal pages are Indonesian only for now.
export const metadata = landingMetadata("en");
export const viewport = landingViewport;

export default function Page() {
  return <LandingPage lang="en" />;
}
