// Darstellung der Nebel-Vorschau (Farben, Texte, Kartenzonen) – ohne Server-Abhängigkeiten, auch im Browser nutzbar.
import type { Ampel, Himmel, HimmelUrteil, RegionErgebnis } from "./typen";

export const AMPEL_FARBE: Record<Ampel, string> = { gruen: "#2e9e5b", gelb: "#e0a100", orange: "#e07b00", rot: "#d64545", unbekannt: "#8a99aa" };
export const AMPEL_HINTERGRUND: Record<Ampel, string> = { gruen: "#e6f5ec", gelb: "#fdf3d6", orange: "#fdebd6", rot: "#fbe3e3", unbekannt: "#eef1f5" };
export const AMPEL_WORT: Record<Ampel, string> = {
  gruen: "Kein Nebel",
  gelb: "Dunst / Hochnebel",
  orange: "Nebel unter den Starts",
  rot: "Nebel bis zu den Starts",
  unbekannt: "Unklar",
};
// Wortwahl für die Prognose (Nacht/Morgen): reine Nebelwahrscheinlichkeit laut Modell, ohne Höhenangabe
export const PROGNOSE_WORT: Record<Ampel, string> = {
  gruen: "Kein Nebel erwartet",
  gelb: "Stellenweise Nebelgefahr",
  orange: "Nebel wahrscheinlich",
  rot: "Nebel sehr wahrscheinlich",
  unbekannt: "Unklar",
};
export const AMPEL_PUNKT: Record<Ampel, string> = { gruen: "🟢", gelb: "🟡", orange: "🟠", rot: "🔴", unbekannt: "⚪" };

export type KartenZeit = "jetzt" | "morgen";

// Kreisförmige Zone je Region (Näherung als Vieleck)
export function zonenFeatures(regionen: RegionErgebnis[], zeit: KartenZeit): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = regionen.map((r) => {
    const ampel = zeit === "jetzt" ? r.ampelJetzt : r.ampelMorgen;
    const ring: [number, number][] = [];
    const n = 40;
    for (let i = 0; i <= n; i++) {
      const w = (i / n) * 2 * Math.PI;
      const dLat = (r.radiusKm / 111.2) * Math.cos(w);
      const dLng = (r.radiusKm / (111.2 * Math.cos((r.lat * Math.PI) / 180))) * Math.sin(w);
      ring.push([r.lng + dLng, r.lat + dLat]);
    }
    return {
      type: "Feature",
      properties: { id: r.id, name: r.name, farbe: AMPEL_FARBE[ampel], beschriftung: `${r.name}\n${(zeit === "jetzt" ? AMPEL_WORT : PROGNOSE_WORT)[ampel]}`, ampel },
      geometry: { type: "Polygon", coordinates: [ring] },
    };
  });
  return { type: "FeatureCollection", features };
}

export const LEERE_ZONEN: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

// Himmel (obere Bildhälfte der Kameras)
export const HIMMEL_ICON: Record<Himmel, string> = { blau: "☀️", teils: "⛅", bedeckt: "☁️", wolke: "🌫", unklar: "❔", dunkel: "🌙" };
export const HIMMEL_WORT: Record<Himmel, string> = { blau: "blauer Himmel", teils: "teils bewölkt", bedeckt: "bedeckt", wolke: "in der Wolke", unklar: "unklar", dunkel: "dunkel" };
export const HIMMEL_REGION_ICON: Record<HimmelUrteil["klasse"], string> = { blau: "☀️", teils: "⛅", bedeckt: "☁️", gemischt: "⛅", unklar: "❔" };
export const HIMMEL_REGION_WORT: Record<HimmelUrteil["klasse"], string> = { blau: "blau", teils: "teils bewölkt", bedeckt: "bedeckt", gemischt: "teils bewölkt", unklar: "unklar" };
