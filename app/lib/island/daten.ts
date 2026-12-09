// Island: Windraster (Open-Meteo), Strassen-Wetterstationen und Webcams (Vegagerðin, offene Daten). Läuft auf dem Server.
// Quellen: Open-Meteo (https://open-meteo.com), Vegagerðin / Icelandic Road and Coastal Administration (https://gagnaveita.vegagerdin.is)

export type WindRaster = {
  abgerufen: string; // ISO
  zeiten: string[]; // UTC "YYYY-MM-DDTHH:MM"
  lat0: number; // Südrand
  lng0: number; // Westrand
  dlat: number;
  dlng: number;
  ny: number;
  nx: number;
  u: number[][]; // je Zeitpunkt: ny*nx Werte (m/s, nach Osten), Zeile 0 = Süden
  v: number[][]; // m/s, nach Norden
  boe: number[][]; // Böen m/s
};

export type Station = { id: number; name: string; lat: number; lng: number; hoehe: number | null; wind: number; boe: number | null; richtung: number | null; temp: number | null; feuchte: number | null; zeit: string | null };
export type Webcam = { name: string; strasse: string; lat: number; lng: number; bilder: { text: string; url: string }[] };

export const GITTER = { lat0: 63.2, lat1: 66.6, dlat: 0.4, lng0: -24.6, lng1: -13.0, dlng: 0.6 };

export function gitterPunkte(): { lat: number[]; lng: number[]; ny: number; nx: number } {
  const lats: number[] = [], lngs: number[] = [];
  const ny = Math.floor((GITTER.lat1 - GITTER.lat0) / GITTER.dlat + 1e-9) + 1;
  const nx = Math.floor((GITTER.lng1 - GITTER.lng0) / GITTER.dlng + 1e-9) + 1;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    lats.push(Math.round((GITTER.lat0 + j * GITTER.dlat) * 100) / 100);
    lngs.push(Math.round((GITTER.lng0 + i * GITTER.dlng) * 100) / 100);
  }
  return { lat: lats, lng: lngs, ny, nx };
}

type OmEintrag = { hourly?: { time?: string[]; wind_speed_10m?: (number | null)[]; wind_direction_10m?: (number | null)[]; wind_gusts_10m?: (number | null)[] } };

export function parseWind(roh: unknown, abgerufen = new Date().toISOString()): WindRaster {
  const g = gitterPunkte();
  const liste = (Array.isArray(roh) ? roh : [roh]) as OmEintrag[];
  if (liste.length !== g.lat.length) throw new Error(`Open-Meteo: ${liste.length} statt ${g.lat.length} Orte`);
  const zeiten = liste[0]?.hourly?.time;
  if (!Array.isArray(zeiten) || !zeiten.length) throw new Error("Open-Meteo: keine Stundenwerte");
  const u: number[][] = zeiten.map(() => new Array(g.lat.length).fill(0));
  const v: number[][] = zeiten.map(() => new Array(g.lat.length).fill(0));
  const boe: number[][] = zeiten.map(() => new Array(g.lat.length).fill(0));
  const r1 = (x: number) => Math.round(x * 10) / 10;
  liste.forEach((e, k) => {
    const h = e.hourly;
    zeiten.forEach((_, t) => {
      const f = h?.wind_speed_10m?.[t];
      const d = h?.wind_direction_10m?.[t];
      const b = h?.wind_gusts_10m?.[t];
      if (typeof f === "number" && typeof d === "number") {
        const rad = (d * Math.PI) / 180; // Richtung, aus der der Wind kommt
        u[t][k] = r1(-f * Math.sin(rad));
        v[t][k] = r1(-f * Math.cos(rad));
      }
      boe[t][k] = typeof b === "number" ? r1(b) : 0;
    });
  });
  return { abgerufen, zeiten, lat0: GITTER.lat0, lng0: GITTER.lng0, dlat: GITTER.dlat, dlng: GITTER.dlng, ny: g.ny, nx: g.nx, u, v, boe };
}

export function windUrl(): string {
  const g = gitterPunkte();
  return `https://api.open-meteo.com/v1/forecast?latitude=${g.lat.join(",")}&longitude=${g.lng.join(",")}&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=ms&forecast_days=2&timezone=GMT`;
}

type VgStation = { Nr?: number; Nafn?: string; Breidd?: number; Lengd?: number; Haed?: number | null; Vindhradi?: number | null; Vindhvida?: number | null; Vindatt?: number | null; Hiti?: number | null; Raki?: number | null; Dags?: string | null };

/** "9.12.2026 16:00:00" (Islandzeit = UTC) → ISO */
export function vgZeit(s: string | null | undefined): string | null {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})\s+(\d{1,2}):(\d{2})/.exec(s ?? "");
  return m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5])).toISOString() : null;
}

const zahl = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);

export function parseStationen(roh: unknown): Station[] {
  if (!Array.isArray(roh)) throw new Error("Vegagerðin: unerwartete Antwort (Stationen)");
  const out: Station[] = [];
  for (const s of roh as VgStation[]) {
    const wind = zahl(s.Vindhradi), lat = zahl(s.Breidd), lng = zahl(s.Lengd);
    if (wind == null || lat == null || lng == null || wind < 0 || wind > 80) continue;
    out.push({ id: s.Nr ?? out.length, name: (s.Nafn ?? "Station").trim(), lat, lng, hoehe: zahl(s.Haed), wind, boe: zahl(s.Vindhvida), richtung: zahl(s.Vindatt), temp: zahl(s.Hiti), feuchte: zahl(s.Raki), zeit: vgZeit(s.Dags) });
  }
  return out;
}

type VgKamera = { Myndavel?: string; Vegheiti?: string; Skyring?: string; Slod?: string; Breidd?: number; Lengd?: number };

export function parseWebcams(roh: unknown): Webcam[] {
  if (!Array.isArray(roh)) throw new Error("Vegagerðin: unerwartete Antwort (Webcams)");
  const map = new Map<string, Webcam>();
  for (const k of roh as VgKamera[]) {
    const lat = zahl(k.Breidd), lng = zahl(k.Lengd);
    if (lat == null || lng == null || !k.Slod || !/^https:\/\/([a-z0-9-]+\.)*vegagerdin\.is\//i.test(k.Slod)) continue;
    const schluessel = `${(k.Myndavel ?? "").trim()}|${lat.toFixed(4)}|${lng.toFixed(4)}`;
    const cam = map.get(schluessel) ?? { name: (k.Myndavel ?? "Webcam").trim(), strasse: (k.Vegheiti ?? "").trim(), lat, lng, bilder: [] };
    cam.bilder.push({ text: (k.Skyring ?? "").trim(), url: k.Slod });
    map.set(schluessel, cam);
  }
  return [...map.values()];
}

const holen = (url: string, accept = "application/json") =>
  fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20000), headers: { Accept: accept, "User-Agent": "vikingfly.ch (Island-Karte)" } });

async function json(url: string): Promise<unknown> {
  const res = await holen(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} für ${new URL(url).host}`);
  return res.json();
}

const speicher = new Map<string, { zeit: number; wert: unknown }>();
async function zwischen<T>(schluessel: string, maxAlterMs: number, lade: () => Promise<T>): Promise<T> {
  const e = speicher.get(schluessel);
  if (e && Date.now() - e.zeit < maxAlterMs) return e.wert as T;
  try {
    const wert = await lade();
    speicher.set(schluessel, { zeit: Date.now(), wert });
    return wert;
  } catch (err) {
    if (e) return e.wert as T; // alte Daten sind besser als keine
    throw err;
  }
}

export const ladeWind = () => zwischen("wind", 30 * 60_000, async () => parseWind(await json(windUrl())));
export const ladeStationen = () => zwischen("stationen", 5 * 60_000, async () => parseStationen(await json("https://gagnaveita.vegagerdin.is/api/vedur2014_1")));
export const ladeWebcams = () => zwischen("webcams", 6 * 3600_000, async () => parseWebcams(await json("https://gagnaveita.vegagerdin.is/api/vefmyndavelar2014_1")));
