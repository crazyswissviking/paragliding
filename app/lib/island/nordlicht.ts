// Nordlicht: Kp-Vorhersage (NOAA SWPC) und Bewölkung (Open-Meteo) auf dem Windraster.
export type Kp = { zeit: number; kp: number }; // Beginn des 3-Stunden-Fensters (ms, UTC)
export type Wolken = { zeiten: string[]; lat0: number; lng0: number; dlat: number; dlng: number; ny: number; nx: number; werte: number[][] };

/** NOAA liefert je nach Fassung Objekte oder Zeilen mit Kopfzeile */
export function parseKp(roh: unknown): Kp[] {
  if (!Array.isArray(roh)) throw new Error("Kp: unerwartete Antwort");
  const kopf = Array.isArray(roh[0]) ? (roh[0] as string[]) : null;
  const zeilen = kopf ? (roh.slice(1) as unknown[][]).map((z) => Object.fromEntries(kopf.map((k, i) => [k, z[i]]))) : (roh as Record<string, unknown>[]);
  const werte = zeilen.flatMap((z) => {
    const t = String(z.time_tag ?? "").replace(" ", "T");
    const zeit = Date.parse(/Z|[+-]\d\d:?\d\d$/.test(t) ? t : `${t}Z`);
    const kp = Number(z.kp ?? z.Kp);
    return Number.isFinite(zeit) && Number.isFinite(kp) && z.kp !== null ? [{ zeit, kp }] : [];
  });
  if (!werte.length) throw new Error("Kp: keine Werte");
  return werte;
}

export const kpBei = (liste: Kp[], ms: number): number | null => liste.find((k) => ms >= k.zeit && ms < k.zeit + 3 * 3600_000)?.kp ?? null;

/** Bewölkung in % am Punkt (bilinear), null ausserhalb des Rasters */
export function wolkenBei(w: Wolken, i: number, lat: number, lng: number): number | null {
  const a = w.werte[i];
  if (!a) return null;
  const fx = (lng - w.lng0) / w.dlng, fy = (lat - w.lat0) / w.dlat;
  if (fx < 0 || fy < 0 || fx > w.nx - 1 || fy > w.ny - 1) return null;
  const x0 = Math.min(Math.floor(fx), w.nx - 2), y0 = Math.min(Math.floor(fy), w.ny - 2);
  const ax = fx - x0, ay = fy - y0, k = y0 * w.nx + x0;
  return (a[k] * (1 - ax) + a[k + 1] * ax) * (1 - ay) + (a[k + w.nx] * (1 - ax) + a[k + w.nx + 1] * ax) * ay;
}

export type Farbe = [number, number, number, number]; // r, g, b, Deckkraft 0…1
const klemme = (x: number) => Math.max(0, Math.min(1, x));
/** Farbe des Nachtschattens nach Sonnenhöhe */
export const nachtFarbe = (sonne: number): Farbe => [8, 18, 46, klemme((-sonne - 0.8) / 11) * 0.5];

/** Stufen der Nordlicht-Quadrate bei freier Sicht, je heller desto besser. Bewölkte Gebiete bleiben leer. */
const STUFEN_GRUEN: Farbe[] = [
  [20, 92, 70, 0.7],
  [14, 150, 82, 0.82],
  [40, 214, 98, 0.9],
  [170, 255, 60, 0.96], // klar und starke Aktivität
];
const STUFEN_ROT: Farbe[] = [
  [112, 20, 36, 0.7],
  [168, 24, 44, 0.82],
  [226, 38, 52, 0.9],
  [255, 92, 72, 0.96],
];

/** Ab Kp 5 rot. Gerundet wie in der Anzeige, 4.67 (Kp 5-) zählt also als 5 */
export const istStark = (kp: number | null): boolean => kp != null && Math.round(kp) >= 5;
export const nordlichtStufen = (kp: number | null): Farbe[] => (istStark(kp) ? STUFEN_ROT : STUFEN_GRUEN);

/** Stufe eines Quadrats, null bei Wolken oder solange es nicht dunkel genug ist */
export function nordlichtStufe(sonne: number, wolken: number, kp: number): number | null {
  if (sonne > -8) return null;
  const bedeckt = klemme(wolken / 100);
  if (bedeckt >= 0.7) return null;
  const chance = (1 - bedeckt) * klemme(0.3 + kp / 7);
  return chance >= 0.6 ? 3 : chance >= 0.4 ? 2 : chance >= 0.22 ? 1 : 0;
}

/** Stufe aus der OVATION-Wahrscheinlichkeit (%); unter 5 % wird nichts gezeigt */
export function ovationStufe(sonne: number, wolken: number, prozent: number): number | null {
  if (sonne > -8 || prozent < 5) return null;
  const bedeckt = klemme(wolken / 100);
  if (bedeckt >= 0.7) return null;
  const chance = (1 - bedeckt) * klemme(prozent / 40);
  return chance >= 0.6 ? 3 : chance >= 0.4 ? 2 : chance >= 0.22 ? 1 : 0;
}
