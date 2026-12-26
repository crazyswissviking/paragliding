// Regionen Islands für die Karte: Flächen (anklickbar), Zoom-Ausschnitte und Beschriftungspunkte.
// Die Flächen sind bewusst grob (aneinanderstossende Vielecke, die auch etwas Meer abdecken); sie dienen als Klickfläche, nicht als amtliche Grenzen.
// Koordinaten: [Länge, Breite]
import type { TextSchluessel } from "../i18n/uebersetzen";

export type Region = {
  id: string;
  name: TextSchluessel;
  flaeche: [number, number][];
  zoom: [[number, number], [number, number]]; // [[West, Süd], [Ost, Nord]]
  label: [number, number];
};

const A: [number, number] = [-24.9, 63.2], B: [number, number] = [-20.4, 63.2], C: [number, number] = [-18.6, 63.2], D: [number, number] = [-13.2, 63.2];
const E: [number, number] = [-13.2, 64.75], F: [number, number] = [-13.2, 66.7], G: [number, number] = [-17.7, 66.7], H: [number, number] = [-21.5, 66.7], I: [number, number] = [-24.9, 66.7];
const J: [number, number] = [-24.9, 65.2], K: [number, number] = [-21.5, 65.2], M: [number, number] = [-20.4, 64.9];
// Eckpunkte des Hochlands (gemeinsame Kanten mit den Nachbarregionen)
const H1: [number, number] = [-20.4, 64.0], H2: [number, number] = [-18.6, 63.95], H3: [number, number] = [-17.2, 64.1], H4: [number, number] = [-15.6, 64.2];
const H5: [number, number] = [-15.6, 64.75], H6: [number, number] = [-16.0, 65.0], H7: [number, number] = [-17.7, 65.0], H8: [number, number] = [-18.5, 65.0];

export const REGIONEN: Region[] = [
  { id: "reykjavik", name: "region.reykjavik", flaeche: [A, B, H1, M, K, J], zoom: [[-24.7, 63.7], [-20.4, 65.2]], label: [-22.3, 64.35] },
  { id: "westfjorde", name: "region.westfjorde", flaeche: [J, K, H, I], zoom: [[-24.6, 65.3], [-21.5, 66.6]], label: [-23.3, 65.95] },
  { id: "norden", name: "region.norden", flaeche: [K, M, H8, H7, G, H], zoom: [[-21.4, 65.0], [-17.7, 66.3]], label: [-19.6, 65.75] },
  { id: "nordosten", name: "region.nordosten", flaeche: [H7, H6, H5, E, F, G], zoom: [[-17.7, 64.9], [-13.4, 66.6]], label: [-15.6, 65.8] },
  { id: "suedosten", name: "region.suedosten", flaeche: [C, D, E, H5, H4, H3, H2], zoom: [[-18.6, 63.6], [-13.5, 64.7]], label: [-15.9, 63.75] },
  { id: "vik", name: "region.vik", flaeche: [B, C, H2, H1], zoom: [[-20.5, 63.3], [-18.6, 64.0]], label: [-19.5, 63.55] },
  { id: "highlands", name: "region.highlands", flaeche: [H1, M, H8, H7, H6, H5, H4, H3, H2], zoom: [[-20.4, 64.0], [-15.6, 65.0]], label: [-18.0, 64.5] },
];

export const GANZ_ISLAND: [[number, number], [number, number]] = [[-24.6, 63.2], [-13.4, 66.6]];

export function regionZoom(id: string): [[number, number], [number, number]] {
  return REGIONEN.find((r) => r.id === id)?.zoom ?? GANZ_ISLAND;
}

/** Region unter einem Punkt, sonst "" */
export function regionBei(lng: number, lat: number): string {
  const drin = (f: [number, number][]) => f.reduce((inn, [x1, y1], i) => {
    const [x2, y2] = f[(i + 1) % f.length];
    return y1 > lat !== y2 > lat && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1 ? !inn : inn;
  }, false);
  return REGIONEN.find((r) => drin(r.flaeche))?.id ?? "";
}

export function regionenFlaechen(name: (k: TextSchluessel) => string) {
  return {
    type: "FeatureCollection" as const,
    features: REGIONEN.map((r) => ({
      type: "Feature" as const,
      geometry: { type: "Polygon" as const, coordinates: [[...r.flaeche, r.flaeche[0]]] },
      properties: { id: r.id, name: name(r.name) },
    })),
  };
}

export function regionenNamen(name: (k: TextSchluessel) => string) {
  return {
    type: "FeatureCollection" as const,
    features: REGIONEN.map((r) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: r.label },
      properties: { id: r.id, name: name(r.name) },
    })),
  };
}
