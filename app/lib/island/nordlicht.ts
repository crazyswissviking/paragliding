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
const ueber = (unten: Farbe, oben: Farbe): Farbe => {
  const a = oben[3] + unten[3] * (1 - oben[3]);
  if (!a) return [0, 0, 0, 0];
  const m = (i: 0 | 1 | 2) => (oben[i] * oben[3] + unten[i] * unten[3] * (1 - oben[3])) / a;
  return [m(0), m(1), m(2), a];
};

/** Farbe eines Punkts: Nachtschatten nach Sonnenhöhe, darauf Wolken (grau) und freie Sicht aufs Nordlicht (grün) */
export function nachtFarbe(sonne: number, schatten: boolean, nordlicht: { wolken: number; kp: number; rand?: number } | null): Farbe {
  let farbe: Farbe = schatten ? [8, 18, 46, klemme((-sonne - 0.8) / 11) * 0.5] : [0, 0, 0, 0];
  if (!nordlicht) return farbe;
  const dunkel = klemme((-sonne - 6) / 6) * klemme(nordlicht.rand ?? 1); // zum Rand des Datengebiets auslaufen
  if (!dunkel) return farbe;
  const bedeckt = klemme(nordlicht.wolken / 100);
  farbe = ueber(farbe, [150, 162, 184, dunkel * bedeckt * 0.45]);
  const staerke = klemme(0.3 + nordlicht.kp / 7);
  return ueber(farbe, [60, 235, 140, dunkel * (1 - bedeckt) ** 2 * staerke * 0.75]);
}
