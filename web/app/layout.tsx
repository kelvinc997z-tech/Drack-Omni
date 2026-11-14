import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { Toaster } from "@/components/toaster";
import { THEME_INIT_SCRIPT } from "@/components/theme-script";
import "./globals.css";

// IBM Plex: built for enterprise software, tabular figures, and unambiguous 0/O 1/l/I,
// which matters when staff read order numbers, SKUs and resi codes all day.
const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans",
  display: "swap",
});
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Drack Omni: Shopee, TikTok Shop & Tokopedia",
  description: "ERP omnichannel: pesanan, stok, produk & laporan untuk Shopee, TikTok Shop dan Tokopedia dalam satu dashboard.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f7fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1120" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={`h-full ${plexSans.variable} ${plexMono.variable}`} suppressHydrationWarning>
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
