// Zentrale Einstellungen der Seite: Hero-Video, Navigation, Farben.

/**
 * Hero-Hintergrund. Drohnenvideo: neue Dateien einfach in public/hero/ ersetzen (gleiche Namen) oder hier andere Pfade eintragen.
 * Ohne Video (video: null) läuft die erzeugte Animation mit Wolken und Windpartikeln.
 */
export const HERO = {
  video: "/hero/drohne.mp4" as string | null, // grosse Version (Desktop)
  videoMobil: "/hero/drohne-mobil.mp4" as string | null, // kleine Version (Handy), optional
  poster: "/hero/poster.jpg" as string | null,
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
