import type { Metadata, Viewport } from "next";
import "./globals.css";
import SiteNav from "./components/SiteNav";
import SiteFooter from "./components/SiteFooter";
import { TAGLINE } from "./lib/seite";

export const metadata: Metadata = {
  metadataBase: new URL("https://vikingfly.ch"),
  title: { default: "VikingFly – Hike & Fly, Meteo, Island", template: "%s · VikingFly" },
  description: `${TAGLINE}. Hike & Fly, Flugwetter, Island-Abenteuer, Events und Blog aus dem Berner Oberland.`,
  icons: { icon: "/favicon.ico" },
  openGraph: {
    title: "VikingFly",
    description: TAGLINE,
    url: "https://vikingfly.ch",
    siteName: "VikingFly",
    images: [{ url: "/vikingfly-logo.webp", width: 1000, height: 1000 }],
    locale: "de_CH",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#0a1424" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>
        <SiteNav />
        <div>{children}</div>
        <SiteFooter />
      </body>
    </html>
  );
}
