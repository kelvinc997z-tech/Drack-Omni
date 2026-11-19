import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Mono, Atkinson_Hyperlegible_Next, Source_Serif_4 } from "next/font/google";
import { Toaster } from "@/components/toaster";
import { THEME_INIT_SCRIPT } from "@/components/theme-script";
import "./globals.css";

// Atkinson Hyperlegible (Braille Institute) keeps 0/O, 1/l/I, 5/S and 8/B apart. Staff match order
// numbers, SKUs and resi codes on screen against parcels and labels all day; a misread is a wrong parcel.
const atkinson = Atkinson_Hyperlegible_Next({
  subsets: ["latin"],
  variable: "--font-atkinson",
  display: "swap",
});
const atkinsonMono = Atkinson_Hyperlegible_Mono({
  subsets: ["latin"],
  variable: "--font-atkinson-mono",
  display: "swap",
});
// Source Serif 4: a transitional serif for page and section headings only, so screens read as reports.
const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-source-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Drack Omni: Shopee, TikTok Shop & Tokopedia",
  description: "ERP omnichannel: pesanan, stok, produk & laporan untuk Shopee, TikTok Shop dan Tokopedia dalam satu dashboard.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1220" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={`h-full ${atkinson.variable} ${atkinsonMono.variable} ${sourceSerif.variable}`} suppressHydrationWarning>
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
