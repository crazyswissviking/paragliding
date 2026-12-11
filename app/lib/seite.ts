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
  modus: "reihenfolge",
  poster: "/hero/poster.jpg",
};

export const TAGLINE = "Wo Berge zu Flügeln werden – Walhalla kann warten";

export const NAV: { name: string; href: string }[] = [
  { name: "Hike & Fly", href: "/hikeandfly" },
  { name: "Meteo", href: "/meteo" },
  { name: "Island", href: "/island" },
  { name: "Events", href: "/termine" },
  { name: "Blog", href: "/blog" },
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
