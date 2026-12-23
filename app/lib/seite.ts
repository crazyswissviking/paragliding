// Zentrale Einstellungen der Seite: Hero-Video, Navigation, Farben.

/**
 * Hero-Hintergrund mit einem oder mehreren Drohnenvideos.
 * - Dateien in public/hero/ ablegen und hier eintragen (gross = Desktop, mobil = kleinere Handy-Version, optional).
 * - modus "reihenfolge": nacheinander abspielen, danach wieder von vorn. "zufall": Start und jede Folge zufällig.
 * - Mit einem einzigen Video läuft es einfach in Schleife.
 * - Leere Liste (videos: []) = erzeugte Animation mit Wolken und Windpartikeln.
 */
export const HERO: {
  videos: { gross: string; mobil?: string }[];
  modus: "reihenfolge" | "zufall";
  poster: string | null;
} = {
  videos: [
    { gross: "/hero/flug1.mp4", mobil: "/hero/flug1-mobil.mp4" },
    { gross: "/hero/flug2.mp4", mobil: "/hero/flug2-mobil.mp4" },
  ],
  modus: "zufall",
  poster: "/hero/poster.jpg",
};


export const NAV: { schluessel: "nav.hikeandfly" | "nav.meteo" | "nav.island" | "nav.events" | "nav.blog"; href: string }[] = [
  { schluessel: "nav.hikeandfly", href: "/hikeandfly" },
  { schluessel: "nav.meteo", href: "/meteo" },
  { schluessel: "nav.island", href: "/island" },
  { schluessel: "nav.events", href: "/termine" },
  { schluessel: "nav.blog", href: "/blog" },
];

export const FARBE = {
  bg: "#0a1424",
  panel: "#101f36",
  panel2: "#14294a",
  linie: "rgba(255,255,255,0.12)",
  text: "#e9f1fb",
  gedaempft: "#9db2cc",
  gold: "#e3a72f",
  himmel: "#6cb8ff",
};
