import type { Viewport } from "next";

// Die Island-Karte läuft bis an den Bildschirmrand, auch neben Kamera und Browserleiste.
export const viewport: Viewport = { viewportFit: "cover" };

export default function IslandLayout({ children }: { children: React.ReactNode }) {
  return children;
}
