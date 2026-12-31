import type { RegenRaster } from "./daten";

// Niederschlag am Punkt (bilinear, mm/h), null ausserhalb des Rasters
export function regenBei(w: RegenRaster, t: number, lat: number, lng: number): number | null {
  const a = w.regen[t];
  if (!a) return null;
  const fx = (lng - w.lng0) / w.dlng, fy = (lat - w.lat0) / w.dlat;
  if (fx < 0 || fy < 0 || fx > w.nx - 1 || fy > w.ny - 1) return null;
  const x0 = Math.min(Math.floor(fx), w.nx - 2), y0 = Math.min(Math.floor(fy), w.ny - 2);
  const ax = fx - x0, ay = fy - y0, i = y0 * w.nx + x0;
  return (a[i] * (1 - ax) + a[i + 1] * ax) * (1 - ay) + (a[i + w.nx] * (1 - ax) + a[i + w.nx + 1] * ax) * ay;
}

// Farbskala Niederschlag: [mm/h, r, g, b, Deckkraft]. Je stärker der Regen, desto weniger sieht man von der Karte.
const REGEN_STUFEN: [number, number, number, number, number][] = [
  [0.05, 150, 212, 255, 0],
  [0.3, 110, 185, 255, 0.28],
  [1, 45, 125, 240, 0.52],
  [3, 30, 70, 205, 0.76],
  [8, 95, 35, 170, 0.94],
];
export function regenFarbe(mm: number): [number, number, number, number] | null {
  if (mm < REGEN_STUFEN[0][0]) return null;
  const S = REGEN_STUFEN;
  if (mm >= S[S.length - 1][0]) { const l = S[S.length - 1]; return [l[1], l[2], l[3], l[4]]; }
  let i = 0;
  while (mm >= S[i + 1][0]) i++;
  const f = (mm - S[i][0]) / (S[i + 1][0] - S[i][0]);
  const mix = (k: 1 | 2 | 3 | 4) => S[i][k] + (S[i + 1][k] - S[i][k]) * f;
  return [mix(1), mix(2), mix(3), mix(4)];
}
export const REGEN_LEGENDE = [0.05, 0.3, 1, 3, 8];
