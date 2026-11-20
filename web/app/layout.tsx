import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Atkinson_Hyperlegible_Mono, Titillium_Web } from "next/font/google";
import { Toaster } from "@/components/toaster";
import { THEME_INIT_SCRIPT } from "@/components/theme-script";
import "./globals.css";

// Titillium Web: the single family for UI and headings (the Owner's choice). It has no 500 weight;
// --font-weight-medium is mapped to 600 in globals.css. Its default digits are already tabular
// (all 0-9 share one advance width), so figures in tiles and tables line up without a feature switch.
const titillium = Titillium_Web({
  subsets: ["latin"],
  weight: ["300", "400", "600", "700"],
  variable: "--font-titillium",
  display: "swap",
});
// Atkinson Hyperlegible Mono keeps 0/O, 1/l/I, 5/S and 8/B apart in identifiers (order no., SKU, resi):
// staff match them against parcels and labels, and a misread is a wrong parcel.
const atkinsonMono = Atkinson_Hyperlegible_Mono({
  subsets: ["latin"],
  variable: "--font-atkinson-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Drack Omni: Shopee, TikTok Shop & Tokopedia",
  description: "ERP omnichannel: pesanan, stok, produk & laporan untuk Shopee, TikTok Shop dan Tokopedia dalam satu dashboard.",
  applicationName: "Drack Omni",
  authors: [{ name: "PT Drack Things Indonesia" }],
  publisher: "PT Drack Things Indonesia",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1220" },
  ],
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // proxy.ts passes the rendered path; /en (the English landing page) gets lang="en", everything else is Indonesian.
  const path = (await headers()).get("x-drack-path") ?? "";
  const lang = path === "/en" || path.startsWith("/en/") ? "en" : "id";
  return (
    <html lang={lang} className={`h-full ${titillium.variable} ${atkinsonMono.variable}`} suppressHydrationWarning>
      <head>
        {/* Resolve the saved theme before first paint so dark-mode users never see a white flash. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
