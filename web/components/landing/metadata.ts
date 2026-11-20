import type { Metadata, Viewport } from "next";
import { COPY, type Lang } from "./copy";

/** Per-language metadata for the landing page, with hreflang alternates between / and /en. */
export function landingMetadata(lang: Lang): Metadata {
  const c = COPY[lang].meta;
  const path = lang === "en" ? "/en" : "/";
  return {
    metadataBase: new URL("https://drack.online"),
    title: { absolute: c.title },
    description: c.description,
    alternates: { canonical: path, languages: { id: "/", en: "/en", "x-default": "/" } },
    openGraph: {
      type: "website",
      url: path,
      siteName: "Drack Omni",
      locale: lang === "en" ? "en_US" : "id_ID",
      alternateLocale: lang === "en" ? ["id_ID"] : ["en_US"],
      title: c.title,
      description: c.description,
      images: [{ url: "/landing/dashboard.webp", width: 2160, height: 1350, alt: c.ogAlt }],
    },
    twitter: { card: "summary_large_image", title: c.title, description: c.description, images: ["/landing/dashboard.webp"] },
  };
}

// The landing page is always dark.
export const landingViewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };
