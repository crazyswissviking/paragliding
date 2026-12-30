// Stationsprognosen der Veðurstofa Íslands (XML-Dienst xmlweather.vedur.is): Bewölkung, Temperatur, Niederschlag, Wind.
// Reine Funktionen (Parser, Interpolation), ohne Netzwerk.
import type { Wolken } from "./nordlicht";

export type VedurOrt = { id: number; name: string; lat: number; lng: number };
export type VedurReihe = VedurOrt & {
  zeit: number[]; // ms UTC, aufsteigend (Schritte 1 bis 6 Stunden)
  wolken: (number | null)[]; // %
  temp: (number | null)[]; // °C
  regen: (number | null)[]; // mm/h
  wind: (number | null)[]; // m/s
  boe: (number | null)[];
  richtung: (number | null)[]; // Grad, woher der Wind kommt
};

export const VEDUR_ORTE_URL = "https://api.vedur.is/weather/stations?active=true";
export const vedurPrognoseUrl = (ids: number[]) =>
  `https://xmlweather.vedur.is/?op_w=xml&type=forec&lang=en&view=xml&ids=${ids.join(";")}&params=F;FG;D;T;N;R`;

export function parseVedurOrte(roh: unknown): VedurOrt[] {
  if (!Array.isArray(roh)) throw new Error("Wetteramt: Stationsliste unerwartet");
  const orte = new Map<number, VedurOrt>();
  for (const s of roh as { station?: number; name?: string; lat?: number; lon?: number }[]) {
    const { station, lat, lon } = s;
    if (typeof station !== "number" || typeof lat !== "number" || typeof lon !== "number") continue;
    if (station <= 0 || station >= 100000 || lat < 63 || lat > 67 || lon < -25 || lon > -13) continue;
    orte.set(station, { id: station, name: (s.name ?? "Station").trim(), lat, lng: lon });
  }
  return [...orte.values()].sort((a, b) => a.id - b.id);
}

const KOMPASS: Record<string, number> = Object.fromEntries("N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW".split(" ").map((k, i) => [k, i * 22.5]));
const feld = (block: string, name: string) => new RegExp(`<${name}>([^<]*)</${name}>`).exec(block)?.[1]?.trim() ?? "";
const zahl = (s: string) => (s !== "" && Number.isFinite(Number(s.replace(",", "."))) ? Number(s.replace(",", ".")) : null);

/** Antwort mit mehreren Stationen; Stationen ohne Bewölkungsprognose fallen weg. */
export function parseVedurPrognose(xml: string, orte: Map<number, VedurOrt>): VedurReihe[] {
  const out: VedurReihe[] = [];
  for (const m of xml.matchAll(/<station\s[^>]*\bid="(\d+)"[^>]*>([\s\S]*?)<\/station>/g)) {
    const ort = orte.get(Number(m[1]));
    if (!ort) continue;
    const r: VedurReihe = { ...ort, zeit: [], wolken: [], temp: [], regen: [], wind: [], boe: [], richtung: [] };
    for (const f of m[2].matchAll(/<forecast>([\s\S]*?)<\/forecast>/g)) {
      const ms = Date.parse(`${feld(f[1], "ftime").replace(" ", "T")}Z`); // Islandzeit = UTC
      if (!Number.isFinite(ms) || (r.zeit.length && ms <= r.zeit[r.zeit.length - 1])) continue;
      r.zeit.push(ms);
      r.wolken.push(zahl(feld(f[1], "N")));
      r.temp.push(zahl(feld(f[1], "T")));
      r.regen.push(zahl(feld(f[1], "R")));
      r.wind.push(zahl(feld(f[1], "F")));
      r.boe.push(zahl(feld(f[1], "FG")));
      r.richtung.push(KOMPASS[feld(f[1], "D").toUpperCase()] ?? null);
    }
    if (r.wolken.some((v) => v != null)) out.push(r);
  }
  return out;
}

/** Wert zur Zeit ms, zwischen zwei Prognoseschritten linear; null bei Lücken über 6 Stunden */
function wertZur(r: VedurReihe, ms: number): number | null {
  let i = r.zeit.findIndex((z) => z >= ms);
  if (i < 0) return null;
  if (r.zeit[i] === ms) return r.wolken[i];
  if (i === 0 || r.zeit[i] - r.zeit[i - 1] > 6 * 3600_000) return null;
  i -= 1;
  const a = r.wolken[i], b = r.wolken[i + 1];
  if (a == null || b == null) return a ?? b;
  return a + ((b - a) * (ms - r.zeit[i])) / (r.zeit[i + 1] - r.zeit[i]);
}

const km = (a: { lat: number; lng: number }, lat: number, lng: number) => Math.hypot((a.lat - lat) * 111, (a.lng - lng) * 111 * Math.cos((lat * Math.PI) / 180));
const REICHWEITE_KM = 120;

/** Bewölkung aus den Stationen auf ein Raster gerechnet (näher = mehr Gewicht). -1 = keine Station in der Nähe. */
export function wolkenRaster(reihen: VedurReihe[], g: { lat: number[]; lng: number[]; ny: number; nx: number }, gitter: { lat0: number; lng0: number; dlat: number; dlng: number }, ab: number, stunden: number): Wolken {
  const gewichte = g.lat.map((lat, k) => reihen.flatMap((r, i) => {
    const d = km(r, lat, g.lng[k]);
    return d <= REICHWEITE_KM ? [{ i, w: 1 / Math.max(5, d) ** 2 }] : [];
  }));
  const zeiten: string[] = [], werte: number[][] = [];
  for (let h = 0; h < stunden; h++) {
    const ms = ab + h * 3600_000;
    const jetzt = reihen.map((r) => wertZur(r, ms));
    zeiten.push(new Date(ms).toISOString().slice(0, 16));
    werte.push(gewichte.map((liste) => {
      let summe = 0, gesamt = 0;
      for (const { i, w } of liste) { const v = jetzt[i]; if (v != null) { summe += v * w; gesamt += w; } }
      return gesamt ? Math.round(summe / gesamt) : -1;
    }));
  }
  return { zeiten, lat0: gitter.lat0, lng0: gitter.lng0, dlat: gitter.dlat, dlng: gitter.dlng, ny: g.ny, nx: g.nx, werte };
}

/** Die dem Punkt nächste Station */
export function naechsteReihe(reihen: VedurReihe[], lat: number, lng: number): { reihe: VedurReihe; km: number } | null {
  let beste: { reihe: VedurReihe; km: number } | null = null;
  for (const reihe of reihen) {
    const d = km(reihe, lat, lng);
    if (!beste || d < beste.km) beste = { reihe, km: d };
  }
  return beste;
}
