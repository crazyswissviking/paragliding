import type { Metadata, Viewport } from "next";
import "./globals.css";
import SiteNav from "./components/SiteNav";
import SiteFooter from "./components/SiteFooter";
import { SprachProvider } from "./lib/i18n/client";
import { holeT } from "./lib/i18n/server";
import { OG_LOCALE } from "./lib/i18n/sprachen";

export async function generateMetadata(): Promise<Metadata> {
  const { sprache, t } = await holeT();
  return {
    metadataBase: new URL("https://vikingfly.ch"),
    title: { default: t("site.titel"), template: "%s · VikingFly" },
    description: `${t("tagline")}. ${t("site.beschreibung")}`,
    icons: { icon: "/favicon.ico" },
    openGraph: {
      title: "VikingFly",
      description: t("tagline"),
      url: "https://vikingfly.ch",
      siteName: "VikingFly",
      images: [{ url: "/vikingfly-logo.webp", width: 1000, height: 1000 }],
      locale: OG_LOCALE[sprache],
      type: "website",
    },
  };
}

export const viewport: Viewport = { themeColor: "#0a1424" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { sprache } = await holeT();
  return (
    <html lang={sprache}>
      <body>
        <SprachProvider sprache={sprache}>
          <SiteNav />
          <div>{children}</div>
          <SiteFooter />
        </SprachProvider>
      </body>
    </html>
  );
}
