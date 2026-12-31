// Weiche Farbflächen (Bewölkung, Niederschlag) als Kartenebene. Als Ebene legen sie sich in der 3D-Ansicht über das Gelände.
import type { CanvasSource, Map as MapLibreMap } from "maplibre-gl";

export type Farbe = [number, number, number, number]; // r, g, b, Deckkraft 0…1
type Raster = { lat0: number; lng0: number; dlat: number; dlng: number; ny: number; nx: number };

const merkY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const B = 360, RAND = 0.03; // Bildbreite; weich auslaufender Rand als Anteil

// Bildebenen von unten nach oben, darüber liegen Regionen, Warnungen und Symbole
const REIHENFOLGE = ["nacht", "aurora", "wolken", "regen", "regionen-flaeche"];
/** Ebene, vor der die Bildebene `id` eingefügt wird */
export const ebeneDarueber = (m: MapLibreMap, id: string) => REIHENFOLGE.slice(REIHENFOLGE.indexOf(id) + 1).find((x) => m.getLayer(x));

/** Geändertes Canvas in die Karte übernehmen */
export function bildHochladen(m: MapLibreMap, id: string) {
  const quelle = m.getSource(id) as CanvasSource | undefined;
  quelle?.play();
  quelle?.pause();
  // In 3D merkt sich die Karte fertige Geländekacheln. Erst eine Stiländerung zeichnet sie mit dem neuen Bild.
  if (m.getTerrain() && m.getLayer(id)) m.setPaintProperty(id, "raster-opacity", m.getPaintProperty(id, "raster-opacity") === 1 ? 0.999 : 1);
}

export function zeichneFlaeche(m: MapLibreMap, id: string, bild: HTMLCanvasElement, g: Raster, farbe: (lat: number, lng: number) => Farbe | null) {
  const sued = g.lat0, nord = g.lat0 + (g.ny - 1) * g.dlat, west = g.lng0, ost = g.lng0 + (g.nx - 1) * g.dlng;
  const oben = merkY(nord), unten = merkY(sued);
  const H = Math.round((B * (oben - unten)) / (((ost - west) * Math.PI) / 180));
  bild.width = B; bild.height = H;
  const ctx = bild.getContext("2d");
  if (!ctx) return;
  const pixel = ctx.createImageData(B, H);
  for (let y = 0; y < H; y++) {
    // Zeilen gleichmässig in Mercator, sonst verrutscht die Fläche nach Norden
    const lat = (Math.atan(Math.sinh(oben + ((unten - oben) * (y + 0.5)) / H)) * 180) / Math.PI;
    for (let x = 0; x < B; x++) {
      const c = farbe(lat, west + ((ost - west) * (x + 0.5)) / B);
      if (!c) continue;
      const rand = Math.min(1, Math.min(x + 0.5, B - x - 0.5) / (B * RAND), Math.min(y + 0.5, H - y - 0.5) / (H * RAND));
      const k = (y * B + x) * 4;
      pixel.data[k] = c[0]; pixel.data[k + 1] = c[1]; pixel.data[k + 2] = c[2]; pixel.data[k + 3] = Math.round(c[3] * rand * 255);
    }
  }
  ctx.putImageData(pixel, 0, 0);
  if (!m.getLayer(id)) {
    m.addSource(id, { type: "canvas", canvas: bild, coordinates: [[west, nord], [ost, nord], [ost, sued], [west, sued]], animate: false });
    m.addLayer({ id, type: "raster", source: id, paint: { "raster-fade-duration": 0, "raster-opacity": 1 } }, ebeneDarueber(m, id));
  }
  bildHochladen(m, id);
  m.setLayoutProperty(id, "visibility", "visible");
}

export const ebeneAus = (m: MapLibreMap, id: string) => { if (m.getLayer(id)) m.setLayoutProperty(id, "visibility", "none"); };

/** Farbverlauf für die Legende, mit derselben Deckkraft wie auf der Karte */
export const verlaufCss = (farben: (Farbe | null)[]) => `linear-gradient(90deg, ${farben.map((c) => (c ? `rgba(${c.slice(0, 3).map(Math.round).join(",")},${c[3].toFixed(2)})` : "rgba(255,255,255,0)")).join(", ")})`;
