// NOAA SWPC: Aurora-Wahrscheinlichkeit (OVATION, 30–90 Minuten voraus) und Sonnenwind in Echtzeit (RTSW).
export type Ovation = { beobachtet: number; prognose: number; lat0: number; lng0: number; ny: number; nx: number; werte: number[] };
export type Sonnenwind = { zeit: number; bz: number | null; tempo: number | null };
export type NoaaDaten = { ovation: Ovation | null; wind: Sonnenwind | null };

// Ausschnitt um Island auf dem 1°-Raster von OVATION
const LAT0 = 60, LNG0 = -30, NY = 11, NX = 23; // 60…70° N, 30…8° W

const zeitpunkt = (t: unknown) => { const s = String(t ?? "").replace(" ", "T"); return Date.parse(/Z|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}Z`); };
const zahl = (v: unknown) => (v == null || v === "" || !Number.isFinite(Number(v)) || Number(v) <= -9990 ? null : Number(v));

export function parseOvation(roh: unknown): Ovation {
  const o = roh as Record<string, unknown>;
  const punkte = o?.coordinates as [number, number, number][] | undefined;
  const beobachtet = zeitpunkt(o?.["Observation Time"]), prognose = zeitpunkt(o?.["Forecast Time"]);
  if (!Array.isArray(punkte) || !Number.isFinite(beobachtet) || !Number.isFinite(prognose)) throw new Error("OVATION: unerwartete Antwort");
  const werte = new Array<number>(NY * NX).fill(0);
  let gefunden = 0;
  for (const [lng, lat, w] of punkte) {
    const x = (lng > 180 ? lng - 360 : lng) - LNG0, y = lat - LAT0;
    if (x < 0 || y < 0 || x >= NX || y >= NY) continue;
    werte[y * NX + x] = w;
    gefunden++;
  }
  if (gefunden < NY * NX) throw new Error("OVATION: Ausschnitt unvollständig");
  return { beobachtet, prognose, lat0: LAT0, lng0: LNG0, ny: NY, nx: NX, werte };
}

/** Aurora-Wahrscheinlichkeit in % am Punkt (bilinear), null ausserhalb */
export function ovationBei(o: Ovation, lat: number, lng: number): number | null {
  const fx = lng - o.lng0, fy = lat - o.lat0;
  if (fx < 0 || fy < 0 || fx > o.nx - 1 || fy > o.ny - 1) return null;
  const x = Math.min(Math.floor(fx), o.nx - 2), y = Math.min(Math.floor(fy), o.ny - 2), ax = fx - x, ay = fy - y, k = y * o.nx + x;
  return (o.werte[k] * (1 - ax) + o.werte[k + 1] * ax) * (1 - ay) + (o.werte[k + o.nx] * (1 - ax) + o.werte[k + o.nx + 1] * ax) * ay;
}

/** OVATION gilt nur rund um «jetzt»: von der Beobachtung bis kurz nach dem Prognosezeitpunkt */
export const ovationGilt = (o: Ovation, ms: number) => ms >= o.beobachtet - 15 * 60_000 && ms <= o.prognose + 30 * 60_000;

/** Neuester Wert des aktiven Satelliten aus einer RTSW-Liste */
function neuester(roh: unknown, feld: string): { zeit: number; wert: number } | null {
  if (!Array.isArray(roh)) return null;
  let best: { zeit: number; wert: number } | null = null;
  for (const z of roh as Record<string, unknown>[]) {
    if (z?.active === false) continue;
    const zeit = zeitpunkt(z?.time_tag), wert = zahl(z?.[feld]);
    if (wert != null && Number.isFinite(zeit) && (!best || zeit > best.zeit)) best = { zeit, wert };
  }
  return best;
}

export function parseSonnenwind(mag: unknown, plasma: unknown): Sonnenwind {
  const bz = neuester(mag, "bz_gsm"), tempo = neuester(plasma, "proton_speed");
  if (!bz && !tempo) throw new Error("Sonnenwind: keine Werte");
  return { zeit: Math.max(bz?.zeit ?? 0, tempo?.zeit ?? 0), bz: bz?.wert ?? null, tempo: tempo?.wert ?? null };
}
