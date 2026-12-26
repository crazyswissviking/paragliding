// Windstärke als Farbbild über dem ganzen Kartengebiet; die Karte legt es (in Web-Mercator) unter ihre Symbole.
// Gleiche Farben wie Partikel und Pfeile, stufenlos: [m/s, r, g, b, Deckkraft]
const WIND: [number, number, number, number, number][] = [
  [0, 111, 211, 168, 0.14],
  [4.5, 182, 227, 95, 0.34],
  [7.5, 243, 223, 62, 0.44],
  [11, 246, 160, 58, 0.52],
  [15.5, 239, 90, 60, 0.58],
  [20, 178, 63, 214, 0.64],
];

export function windFarbe(ms: number): [number, number, number, number] {
  const i = WIND.findIndex((s) => ms < s[0]);
  const a = WIND[i < 0 ? WIND.length - 1 : Math.max(0, i - 1)], b = WIND[i < 0 ? WIND.length - 1 : i];
  const f = b[0] === a[0] ? 0 : (ms - a[0]) / (b[0] - a[0]);
  return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f, a[4] + (b[4] - a[4]) * f];
}

const B = 420, H = 300, RAND = 0.03; // Bildgrösse; weicher Rand als Anteil
export type Grenzen = { sued: number; nord: number; west: number; ost: number };
export const rasterGrenzen = (w: { lat0: number; dlat: number; ny: number; lng0: number; dlng: number; nx: number }): Grenzen => ({ sued: w.lat0, nord: w.lat0 + (w.ny - 1) * w.dlat, west: w.lng0, ost: w.lng0 + (w.nx - 1) * w.dlng });
const merkY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

export function windBildEcken(g: Grenzen): [[number, number], [number, number], [number, number], [number, number]] {
  return [[g.west, g.nord], [g.ost, g.nord], [g.ost, g.sued], [g.west, g.sued]];
}

export function windBild(cv: HTMLCanvasElement, g: Grenzen, windAn: (lat: number, lng: number) => { u: number; v: number } | null): void {
  cv.width = B; cv.height = H;
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  const oben = merkY(g.nord), unten = merkY(g.sued);
  const bild = ctx.createImageData(B, H);
  for (let y = 0; y < H; y++) {
    // Zeilen gleichmässig in Mercator, sonst verrutscht die Fläche nach Norden
    const lat = (Math.atan(Math.sinh(oben + ((unten - oben) * (y + 0.5)) / H)) * 180) / Math.PI;
    for (let x = 0; x < B; x++) {
      const uv = windAn(Math.min(g.nord, Math.max(g.sued, lat)), g.west + ((g.ost - g.west) * x) / (B - 1));
      if (!uv) continue;
      const c = windFarbe(Math.hypot(uv.u, uv.v));
      const rand = Math.min(1, Math.min(x + 0.5, B - x - 0.5) / (B * RAND), Math.min(y + 0.5, H - y - 0.5) / (H * RAND));
      const i = (y * B + x) * 4;
      bild.data[i] = c[0]; bild.data[i + 1] = c[1]; bild.data[i + 2] = c[2]; bild.data[i + 3] = Math.round(c[3] * rand * 255);
    }
  }
  ctx.putImageData(bild, 0, 0);
}
