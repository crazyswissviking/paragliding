// Grosses, grobes Raster rund um Island aus dem DWD-Modell ICON (über Open-Meteo): Luftdruck für Isobaren und Druckzentren, Wind für das Gebiet ausserhalb Islands.
import { wertBei } from "./zeit";

// Weit grösser als Island: die Zentren, die den Wind antreiben, liegen oft über dem Nordatlantik oder Grönland.
export const DRUCK_GITTER = { lat0: 54, dlat: 2, ny: 11, lng0: -50, dlng: 4, nx: 16 };

export type DruckRaster = {
  abgerufen: string;
  zeiten: string[]; // UTC "YYYY-MM-DDTHH:MM"
  p: (number | null)[][]; // je Rasterpunkt (Zeile 0 = Süden) die Stundenwerte in hPa
  u: (number | null)[][]; // Wind nach Osten / Norden in m/s, gleiche Anordnung
  v: (number | null)[][];
};

export type Zentrum = { art: "hoch" | "tief"; lat: number; lng: number; hpa: number };

export function druckUrl(): string {
  const G = DRUCK_GITTER, lat: number[] = [], lng: number[] = [];
  for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) { lat.push(G.lat0 + j * G.dlat); lng.push(G.lng0 + i * G.dlng); }
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat.join(",")}&longitude=${lng.join(",")}&models=icon_seamless&hourly=pressure_msl,wind_speed_10m,wind_direction_10m&wind_speed_unit=ms&forecast_days=3&timezone=GMT`;
}

export function parseDruck(roh: unknown, abgerufen = new Date().toISOString()): DruckRaster {
  const n = DRUCK_GITTER.nx * DRUCK_GITTER.ny;
  const liste = (Array.isArray(roh) ? roh : [roh]) as { hourly?: { time?: string[]; pressure_msl?: (number | null)[]; wind_speed_10m?: (number | null)[]; wind_direction_10m?: (number | null)[] } }[];
  if (liste.length !== n) throw new Error(`Open-Meteo: ${liste.length} statt ${n} Orte (Luftdruck)`);
  const zeiten = liste[0]?.hourly?.time;
  if (!Array.isArray(zeiten) || !zeiten.length) throw new Error("Open-Meteo: keine Stundenwerte (Luftdruck)");
  const zahl = (v: unknown) => (typeof v === "number" ? v : null);
  const runde = (v: number) => Math.round(v * 10) / 10;
  const wind = (k: "sin" | "cos") => liste.map((e) => zeiten.map((_, t) => {
    const f = zahl(e.hourly?.wind_speed_10m?.[t]), d = zahl(e.hourly?.wind_direction_10m?.[t]);
    return f == null || d == null ? null : runde(-f * Math[k]((d * Math.PI) / 180)); // Richtung = woher der Wind kommt
  }));
  return { abgerufen, zeiten, p: liste.map((e) => zeiten.map((_, t) => { const v = zahl(e.hourly?.pressure_msl?.[t]); return v == null ? null : runde(v); })), u: wind("sin"), v: wind("cos") };
}

/** Wind aus dem groben Raster am Ort, bilinear gemischt; ausserhalb null */
export function grosswindBei(r: DruckRaster, t: number, lat: number, lng: number): { u: number; v: number } | null {
  const { nx, ny, lat0, dlat, lng0, dlng } = DRUCK_GITTER;
  const x = (lng - lng0) / dlng, y = (lat - lat0) / dlat;
  if (!r.u || x < 0 || y < 0 || x > nx - 1 || y > ny - 1) return null;
  const x0 = Math.min(nx - 2, Math.floor(x)), y0 = Math.min(ny - 2, Math.floor(y)), ax = x - x0, ay = y - y0, i = y0 * nx + x0;
  const t0 = Math.floor(t + 1e-6), at = Math.max(0, t - t0);
  const wert = (a: (number | null)[][], k: number) => {
    const p = a[k]?.[t0] ?? null, q = at > 1e-6 ? (a[k]?.[t0 + 1] ?? p) : p;
    return p == null || q == null ? null : p + (q - p) * at;
  };
  const misch = (a: (number | null)[][]) => {
    const w = [wert(a, i), wert(a, i + 1), wert(a, i + nx), wert(a, i + nx + 1)];
    if (w.some((z) => z == null)) return null;
    const [p, q, s, z] = w as number[];
    return (p * (1 - ax) + q * ax) * (1 - ay) + (s * (1 - ax) + z * ax) * ay;
  };
  const u = misch(r.u), v = misch(r.v);
  return u == null || v == null ? null : { u, v };
}

// Scheitel einer Parabel durch drei Nachbarwerte: Verschiebung in Rasterschritten (−0,5 … 0,5)
const scheitel = (a: number, b: number, c: number) => {
  const n = a - 2 * b + c;
  return n === 0 ? 0 : Math.max(-0.5, Math.min(0.5, (a - c) / (2 * n)));
};

/** Zentren zum (gebrochenen) Stundenindex: tiefster bzw. höchster Wert im Umkreis, nicht am Rand des Rasters */
export function druckZentren(r: DruckRaster, t: number): Zentrum[] {
  const { nx, ny, lat0, dlat, lng0, dlng } = DRUCK_GITTER;
  const w = r.p.map((reihe) => wertBei(reihe, t));
  const gefunden: (Zentrum & { staerke: number; i: number; j: number })[] = [];
  for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = w[j * nx + i];
    if (v == null) continue;
    let min = true, max = true, summe = 0, zahl = 0;
    for (let y = Math.max(0, j - 2); y <= Math.min(ny - 1, j + 2); y++) for (let x = Math.max(0, i - 2); x <= Math.min(nx - 1, i + 2); x++) {
      const u = w[y * nx + x];
      if (u == null || (x === i && y === j)) continue;
      if (u < v) min = false;
      if (u > v) max = false;
      summe += u; zahl++;
    }
    if (min === max || !zahl) continue;
    const staerke = Math.abs(v - summe / zahl);
    if (staerke < 1.5) continue; // flache Dellen weglassen
    const n = (x: number, y: number) => w[y * nx + x] ?? v;
    gefunden.push({ art: min ? "tief" : "hoch", lat: lat0 + (j + scheitel(n(i, j - 1), v, n(i, j + 1))) * dlat, lng: lng0 + (i + scheitel(n(i - 1, j), v, n(i + 1, j))) * dlng, hpa: Math.round(v), staerke, i, j });
  }
  // Gleich hohe Nachbarpunkte nur einmal zeigen
  const aus: typeof gefunden = [];
  for (const z of gefunden.sort((a, b) => b.staerke - a.staerke)) if (!aus.some((a) => a.art === z.art && Math.abs(a.i - z.i) <= 2 && Math.abs(a.j - z.j) <= 2)) aus.push(z);
  return aus.map(({ art, lat, lng, hpa }) => ({ art, lat, lng, hpa }));
}
