// Island: Windraster (Open-Meteo), Strassen-Wetterstationen und Webcams (Vegagerðin, offene Daten). Läuft auf dem Server.
// Quellen: Open-Meteo (https://open-meteo.com), Vegagerðin / Icelandic Road and Coastal Administration (https://gagnaveita.vegagerdin.is),
// Veðurstofa Íslands / Icelandic Met Office (https://api.vedur.is/weather, offene Daten, Namensnennung)

import { parseOvation, parseSonnenwind } from "./noaa";
import { unstable_cache } from "next/cache";
import { druckUrl, parseDruck } from "./druck";
import { ORTE, type Ort } from "./orte";
import { capLinks, parseCap, type Warnung } from "./cap";
import { parseNetz, parseZustand, verbinde } from "./strassen";
import { parseKp, type Wolken } from "./nordlicht";
import { parseVedurOrte, parseVedurPrognose, vedurPrognoseUrl, VEDUR_ORTE_URL, wolkenRaster, type VedurReihe } from "./vedur";
import { parseErdbeben, type Erdbeben } from "./erdbeben";

export type { Warnung, Erdbeben };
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

export type Station = { id: number; name: string; lat: number; lng: number; hoehe: number | null; wind: number; boe: number | null; richtung: number | null; temp: number | null; feuchte: number | null; zeit: string | null; quelle?: "vg" | "vedur" };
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
  return `https://api.open-meteo.com/v1/forecast?latitude=${g.lat.join(",")}&longitude=${g.lng.join(",")}&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=ms&forecast_days=8&timezone=GMT`;
}

// ---- Niederschlag (Open-Meteo-Modell), feineres Raster als der Wind, eigene Abfrage ----
export type RegenRaster = {
  abgerufen: string; // ISO
  zeiten: string[]; // UTC "YYYY-MM-DDTHH:MM"
  lat0: number; lng0: number; dlat: number; dlng: number; ny: number; nx: number;
  regen: number[][]; // mm/h (Regen und Schnee), je Zeitpunkt ny*nx Werte, Zeile 0 = Süden
};
export const REGEN_GITTER = { lat0: 63.2, lat1: 66.6, dlat: 0.25, lng0: -24.6, lng1: -13.0, dlng: 0.4 };
const REGEN_BLOCK = 210; // Orte pro Anfrage (kurze Adressen)

export function regenPunkte(): { lat: number[]; lng: number[]; ny: number; nx: number } {
  const G = REGEN_GITTER;
  const ny = Math.floor((G.lat1 - G.lat0) / G.dlat + 1e-9) + 1;
  const nx = Math.floor((G.lng1 - G.lng0) / G.dlng + 1e-9) + 1;
  const lat: number[] = [], lng: number[] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    lat.push(Math.round((G.lat0 + j * G.dlat) * 100) / 100);
    lng.push(Math.round((G.lng0 + i * G.dlng) * 100) / 100);
  }
  return { lat, lng, ny, nx };
}

export function regenUrls(): string[] {
  const g = regenPunkte();
  const urls: string[] = [];
  for (let a = 0; a < g.lat.length; a += REGEN_BLOCK) {
    urls.push(`https://api.open-meteo.com/v1/forecast?latitude=${g.lat.slice(a, a + REGEN_BLOCK).join(",")}&longitude=${g.lng.slice(a, a + REGEN_BLOCK).join(",")}&hourly=precipitation&forecast_days=8&timezone=GMT`);
  }
  return urls;
}

/** `bloecke`: Antworten der Anfragen aus regenUrls() in derselben Reihenfolge (je ein Array von Orten). */
export function parseRegen(bloecke: unknown[], abgerufen = new Date().toISOString()): RegenRaster {
  const g = regenPunkte();
  const liste = bloecke.flatMap((b) => (Array.isArray(b) ? b : [b])) as OmEintrag2[];
  if (liste.length !== g.lat.length) throw new Error(`Open-Meteo: ${liste.length} statt ${g.lat.length} Orte (Regen)`);
  const zeiten = liste[0]?.hourly?.time;
  if (!Array.isArray(zeiten) || !zeiten.length) throw new Error("Open-Meteo: keine Stundenwerte (Regen)");
  const regen: number[][] = zeiten.map(() => new Array(g.lat.length).fill(0));
  liste.forEach((e, k) => {
    zeiten.forEach((_, t) => {
      const n = e.hourly?.precipitation?.[t];
      regen[t][k] = typeof n === "number" ? Math.round(Math.max(0, n) * 10) / 10 : 0;
    });
  });
  const G = REGEN_GITTER;
  return { abgerufen, zeiten, lat0: G.lat0, lng0: G.lng0, dlat: G.dlat, dlng: G.dlng, ny: g.ny, nx: g.nx, regen };
}
type OmEintrag2 = { hourly?: { time?: string[]; precipitation?: (number | null)[] } };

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
    out.push({ id: s.Nr ?? out.length, name: (s.Nafn ?? "Station").trim(), lat, lng, hoehe: zahl(s.Haed), wind, boe: zahl(s.Vindhvida), richtung: zahl(s.Vindatt), temp: zahl(s.Hiti), feuchte: zahl(s.Raki), zeit: vgZeit(s.Dags), quelle: "vg" });
  }
  return out;
}

// ---- Veðurstofa Íslands (Icelandic Met Office): automatische Stationen, Stundenwerte ----
type VeStation = { station?: number; name?: string; lat?: number; lon?: number; ele?: number | null; ending?: number | null };
type VeBeob = { station?: number; time?: string | null; t?: number | null; rh?: number | null; f?: number | null; fx?: number | null; fg?: number | null; d?: number | null };

export const VEDUR_STATIONEN_URL = "https://api.vedur.is/weather/stations?active=true&station_type=sj";
export const VEDUR_MESSUNGEN_URL = "https://api.vedur.is/weather/observations/aws/hour/latest?parameters=basic";
const MAX_ALTER_MS = 3 * 3600_000; // ältere Messungen gelten als veraltet

/** Stationen des Wetteramts mit ihrer letzten Stundenmessung (Windrichtung = Herkunft, wie bei Vegagerðin). */
export function parseWetteramt(stationenRoh: unknown, messungenRoh: unknown, jetzt = Date.now()): Station[] {
  if (!Array.isArray(stationenRoh) || !Array.isArray(messungenRoh)) throw new Error("Wetteramt: unerwartete Antwort");
  const orte = new Map<number, VeStation>();
  for (const s of stationenRoh as VeStation[]) if (typeof s.station === "number" && s.ending == null) orte.set(s.station, s);
  const letzte = new Map<number, { b: VeBeob; ms: number }>();
  for (const b of messungenRoh as VeBeob[]) {
    if (typeof b.station !== "number" || typeof b.time !== "string") continue;
    const ms = Date.parse(`${b.time}Z`); // Islandzeit = UTC
    if (!Number.isFinite(ms) || jetzt - ms > MAX_ALTER_MS || ms - jetzt > 3600_000) continue; // veraltet oder unsinnig (z. B. Jahr 6998)
    const alt = letzte.get(b.station);
    if (!alt || ms > alt.ms) letzte.set(b.station, { b, ms });
  }
  const out: Station[] = [];
  for (const [nr, { b, ms }] of letzte) {
    const o = orte.get(nr);
    const wind = zahl(b.f), lat = zahl(o?.lat), lng = zahl(o?.lon);
    if (!o || wind == null || lat == null || lng == null || wind < 0 || wind > 80) continue;
    out.push({ id: 1_000_000 + nr, name: (o.name ?? "Station").trim(), lat, lng, hoehe: zahl(o.ele), wind, boe: zahl(b.fg) ?? zahl(b.fx), richtung: zahl(b.d), temp: zahl(b.t), feuchte: zahl(b.rh), zeit: new Date(ms).toISOString(), quelle: "vedur" });
  }
  return out;
}

/** Nimmt Stationen aus `zusatz` nur auf, wenn in der Nähe (< 400 m) noch keine Station aus `basis` steht. */
export function ohneDoppelte(basis: Station[], zusatz: Station[]): Station[] {
  const nah = (a: Station, b: Station) => {
    const dy = (a.lat - b.lat) * 111_000;
    const dx = (a.lng - b.lng) * 111_000 * Math.cos((a.lat * Math.PI) / 180);
    return Math.hypot(dx, dy) < 400;
  };
  return [...basis, ...zusatz.filter((s) => !basis.some((k) => nah(k, s)))];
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

const holen = (url: string, accept = "application/json", zeit = 20000) =>
  fetch(url, { cache: "no-store", signal: AbortSignal.timeout(zeit), headers: { Accept: accept, "User-Agent": "vikingfly.ch (Island-Karte)" } });

// Zwei Versuche: ein Aussetzer (keine Antwort, Serverfehler) soll nicht gleich zur Fehlermeldung führen.
// Die Zeiten sind so gewählt, dass beide innerhalb der 30 Sekunden der Schnittstellen Platz haben.
async function json(url: string): Promise<unknown> {
  for (let versuch = 1; ; versuch++) {
    let res: Response;
    try {
      res = await holen(url, "application/json", 12000);
      if (res.ok) return await res.json();
    } catch (err) {
      if (versuch >= 2) throw err;
      continue;
    }
    // Bei «zu viele Anfragen» und anderen 4xx hilft sofortiges Nachfragen nicht
    if (versuch >= 2 || res.status < 500) throw new Error(`HTTP ${res.status} für ${new URL(url).host}`);
    await new Promise((r) => setTimeout(r, 1000));
  }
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

// Prognosen zusätzlich im dauerhaften Zwischenspeicher von Next/Vercel: er übersteht neue Deployments.
// Ist ein Eintrag zu alt, wird er noch geliefert und im Hintergrund erneuert; scheitert das, bleibt der alte stehen.
// Bei geänderter Form der Daten die Versionsnummer erhöhen.
function dauerhaft<T>(schluessel: string, maxAlterMs: number, lade: () => Promise<T>): Promise<T> {
  return zwischen(schluessel, 5 * 60_000, unstable_cache(lade, ["island", schluessel, "v2"], { revalidate: maxAlterMs / 1000 }));
}

export const ladeRegen = () => dauerhaft("regen", 3 * 3600_000, async () => parseRegen(await Promise.all(regenUrls().map((u) => json(u)))));
export const ladeWind = () => dauerhaft("wind", 2 * 3600_000, async () => parseWind(await json(windUrl())));
const ladeVegagerdin = () => zwischen("stationen-vg", 5 * 60_000, async () => parseStationen(await json("https://gagnaveita.vegagerdin.is/api/vedur2014_1")));
const ladeStationsliste = () => zwischen("stationsliste-vedur", 24 * 3600_000, () => json(VEDUR_STATIONEN_URL));
const ladeWetteramt = () => zwischen("stationen-vedur", 10 * 60_000, async () => parseWetteramt(await ladeStationsliste(), await json(VEDUR_MESSUNGEN_URL)));

/** Vegagerðin-Stationen plus Stationen des Wetteramts; fällt eine Quelle aus, zählt die andere. */
export async function ladeStationen(): Promise<Station[]> {
  const [vg, ve] = await Promise.allSettled([ladeVegagerdin(), ladeWetteramt()]);
  if (vg.status === "rejected" && ve.status === "rejected") throw vg.reason;
  if (vg.status === "rejected") console.error("Island/Vegagerðin:", vg.reason instanceof Error ? vg.reason.message : vg.reason);
  if (ve.status === "rejected") console.error("Island/Wetteramt:", ve.reason instanceof Error ? ve.reason.message : ve.reason);
  return ohneDoppelte(vg.status === "fulfilled" ? vg.value : [], ve.status === "fulfilled" ? ve.value : []);
}
// --- Windprognose für die Stationen (Open-Meteo, je Station ein Ort, 7 Tage) ---
export type StationsPrognose = {
  abgerufen: string;
  zeiten: string[]; // UTC "YYYY-MM-DDTHH:MM"
  ids: number[]; // Station-IDs, gleiche Reihenfolge wie f/d/g
  f: (number | null)[][]; // je Station, je Stunde: Wind m/s
  d: (number | null)[][]; // Richtung, aus der der Wind kommt (Grad)
  g: (number | null)[][]; // Böen m/s
};
const PROGNOSE_BLOCK = 100;
export function prognoseUrls(st: { lat: number; lng: number }[]): string[] {
  const urls: string[] = [];
  const r = (x: number) => Math.round(x * 1000) / 1000;
  for (let a = 0; a < st.length; a += PROGNOSE_BLOCK) {
    const b = st.slice(a, a + PROGNOSE_BLOCK);
    urls.push(`https://api.open-meteo.com/v1/forecast?latitude=${b.map((s) => r(s.lat)).join(",")}&longitude=${b.map((s) => r(s.lng)).join(",")}&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=ms&forecast_days=8&timezone=GMT`);
  }
  return urls;
}
export function parseStationsprognose(ids: number[], bloecke: unknown[], abgerufen = new Date().toISOString()): StationsPrognose {
  const liste = bloecke.flatMap((b) => (Array.isArray(b) ? b : [b])) as OmEintrag[];
  if (liste.length !== ids.length) throw new Error(`Open-Meteo: ${liste.length} statt ${ids.length} Stationen`);
  const zeiten = liste[0]?.hourly?.time;
  if (!Array.isArray(zeiten) || !zeiten.length) throw new Error("Open-Meteo: keine Stundenwerte");
  const zahlen = (a: (number | null)[] | undefined, stellen: number) =>
    zeiten.map((_, t) => (typeof a?.[t] === "number" ? Math.round((a[t] as number) * 10 ** stellen) / 10 ** stellen : null));
  return {
    abgerufen, zeiten, ids,
    f: liste.map((e) => zahlen(e.hourly?.wind_speed_10m, 1)),
    d: liste.map((e) => zahlen(e.hourly?.wind_direction_10m, 0)),
    g: liste.map((e) => zahlen(e.hourly?.wind_gusts_10m, 1)),
  };
}
export const ladeStationsprognose = () => dauerhaft("stationsprognose", 3 * 3600_000, async () => {
  const st = (await ladeStationen()).slice().sort((a, b) => a.id - b.id);
  return parseStationsprognose(st.map((s) => s.id), await Promise.all(prognoseUrls(st).map((u) => json(u))));
});
// --- Wettersymbole: Stundenprognose an festen Orten (Open-Meteo) ---
export type OrtPrognose = {
  id: string; name: string; lat: number; lng: number;
  code: (number | null)[]; temp: (number | null)[]; regen: (number | null)[]; schnee: (number | null)[];
  wolken: (number | null)[]; wind: (number | null)[]; boe: (number | null)[];
};
export type OrtePrognose = { abgerufen: string; zeiten: string[]; orte: OrtPrognose[] };
export function orteUrl(orte: Ort[]): string {
  const r = (x: number) => Math.round(x * 1000) / 1000;
  return `https://api.open-meteo.com/v1/forecast?latitude=${orte.map((o) => r(o.lat)).join(",")}&longitude=${orte.map((o) => r(o.lng)).join(",")}&hourly=weather_code,temperature_2m,precipitation,snowfall,cloud_cover,wind_speed_10m,wind_gusts_10m&wind_speed_unit=ms&forecast_days=10&timezone=GMT`;
}
type OmOrt = { hourly?: Record<string, (number | null)[] | string[] | undefined> };
export function parseOrte(orte: Ort[], roh: unknown, abgerufen = new Date().toISOString()): OrtePrognose {
  const liste = (Array.isArray(roh) ? roh : [roh]) as OmOrt[];
  if (liste.length !== orte.length) throw new Error(`Open-Meteo: ${liste.length} statt ${orte.length} Orte`);
  const zeiten = liste[0]?.hourly?.time as string[] | undefined;
  if (!Array.isArray(zeiten) || !zeiten.length) throw new Error("Open-Meteo: keine Stundenwerte");
  const feld = (e: OmOrt, name: string) => zeiten.map((_, t) => {
    const v = (e.hourly?.[name] as (number | null)[] | undefined)?.[t];
    return typeof v === "number" ? v : null;
  });
  return {
    abgerufen, zeiten,
    orte: orte.map((o, i) => ({
      ...o,
      code: feld(liste[i], "weather_code"), temp: feld(liste[i], "temperature_2m"), regen: feld(liste[i], "precipitation"),
      schnee: feld(liste[i], "snowfall"), wolken: feld(liste[i], "cloud_cover"), wind: feld(liste[i], "wind_speed_10m"), boe: feld(liste[i], "wind_gusts_10m"),
    })),
  };
}
export const ladeOrte = () => dauerhaft("orte10", 3 * 3600_000, async () => parseOrte(ORTE, await json(orteUrl(ORTE))));

// --- Luftdruck für die Hoch- und Tiefdruckzentren (Open-Meteo, 3 Stunden zwischengespeichert) ---
export const ladeDruck = () => dauerhaft("druck", 3 * 3600_000, async () => parseDruck(await json(druckUrl())));

// --- Erdbeben (Quakes-API der Veðurstofa Íslands, letzte 7 Tage, ab M 3) ---
export const ladeErdbeben = () => zwischen("erdbeben", 5 * 60_000, async () => {
  const jetzt = Date.now();
  const f = (t: number) => new Date(t).toISOString().slice(0, 19);
  const roh = await json(`https://api.vedur.is/quakes/events?start_time=${f(jetzt - 7 * 24 * 3600_000)}&end_time=${f(jetzt)}&size_min=3`);
  return { abgerufen: new Date(jetzt).toISOString(), beben: parseErdbeben(roh, 3) };
});

// --- Warnungen (CAP-Feed der Veðurstofa Íslands) ---
const CAP_FEED = "https://api.vedur.is/cap/v1/capbroker/active/feed/met";
export const ladeWarnungen = () => zwischen("warnungen", 10 * 60_000, async () => {
  const text = async (u: string) => {
    const res = await holen(u, "application/atom+xml, application/cap+xml, application/xml, text/xml, */*");
    if (!res.ok) throw new Error(`HTTP ${res.status} für ${new URL(u).host}`);
    return res.text();
  };
  const feed = await text(CAP_FEED);
  let warnungen = parseCap(feed);
  if (!/<(?:\w+:)?alert[\s>]/.test(feed)) {
    const links = capLinks(feed).map((l) => new URL(l, CAP_FEED).toString()).slice(0, 30);
    const teile = await Promise.allSettled(links.map(text));
    if (links.length && teile.every((t) => t.status === "rejected")) throw new Error("CAP-Meldungen nicht abrufbar");
    warnungen = parseCap(teile.flatMap((t) => (t.status === "fulfilled" ? [t.value] : [])).join("\n"));
  }
  return { abgerufen: new Date().toISOString(), warnungen };
});

export const ladeWebcams = () => zwischen("webcams", 6 * 3600_000, async () => parseWebcams(await json("https://gagnaveita.vegagerdin.is/api/vefmyndavelar2014_1")));

// --- Hinweise für die Warndreiecke: SafeTravel (ICE-SAR) und Strassensperren (Vegagerðin, CC BY 4.0) ---
export const ladeSafetravel = () => zwischen("safetravel", 10 * 60_000, async () => {
  const res = await holen("https://safetravel.is/wp-json/wp/v2/alert?per_page=100&_fields=id", "application/json");
  if (!res.ok) throw new Error(`SafeTravel: HTTP ${res.status}`);
  const liste: unknown = await res.json();
  if (!Array.isArray(liste)) throw new Error("SafeTravel: unerwartete Antwort");
  return liste.length;
});

// Nur echte Sperren: gesperrt oder wegen Wetter unpassierbar. Im Winter nicht geräumte Hochlandpisten zählen nicht.
export const zaehleSperren = (liste: { AstandYfirbord?: string | null }[]) =>
  liste.filter((x) => x.AstandYfirbord === "LOKAD" || x.AstandYfirbord === "OFAERT_VEDUR").length;

export const ladeStrassensperren = () => zwischen("strassensperren", 10 * 60_000, async () => {
  const res = await holen("https://gagnaveita.vegagerdin.is/api/faerd2017_1", "application/json");
  if (!res.ok) throw new Error(`Vegagerðin: HTTP ${res.status}`);
  const liste: unknown = await res.json();
  if (!Array.isArray(liste) || !liste.length) throw new Error("Vegagerðin: unerwartete Antwort");
  return zaehleSperren(liste);
});

// --- Strassenzustand als Linien ---
const NETZ_URL = "https://gagnaveita.vegagerdin.is/geoserver/wfs?service=WFS&version=1.0.0&request=GetFeature&typeName=gis:faerdferlar2017_1&outputFormat=application/json&srsName=EPSG:4326";
const ladeNetz = () => dauerhaft("strassennetz", 7 * 24 * 3600_000, async () => {
  const res = await holen(NETZ_URL, "application/json", 45000);
  if (!res.ok) throw new Error(`Vegagerðin (Netz): HTTP ${res.status}`);
  return parseNetz(await res.json());
});
const ladeZustand = () => zwischen("strassenzustand", 10 * 60_000, async () => parseZustand(await json("https://gagnaveita.vegagerdin.is/api/faerd2017_1")));
export const ladeStrassen = async () => verbinde(await ladeNetz(), await ladeZustand());

// --- Nordlicht ---
export const ladeKp = () => zwischen("kp", 30 * 60_000, async () => parseKp(await json("https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json")));

export const ladeOvation = () => zwischen("ovation", 5 * 60_000, async () => parseOvation(await json("https://services.swpc.noaa.gov/json/ovation_aurora_latest.json")));
export const ladeSonnenwind = () => zwischen("sonnenwind", 5 * 60_000, async () => {
  const [mag, plasma] = await Promise.all(["mag", "wind"].map((n) => json(`https://services.swpc.noaa.gov/json/rtsw/rtsw_${n}_1m.json`).catch(() => null)));
  return parseSonnenwind(mag, plasma);
});

export const ladeWolken = () => dauerhaft("wolken", 3 * 3600_000, async (): Promise<Wolken> => {
  const g = gitterPunkte();
  const roh = await json(`https://api.open-meteo.com/v1/forecast?latitude=${g.lat.join(",")}&longitude=${g.lng.join(",")}&hourly=cloud_cover&forecast_days=8&timezone=GMT`);
  const liste = (Array.isArray(roh) ? roh : [roh]) as { hourly?: { time?: string[]; cloud_cover?: (number | null)[] } }[];
  const zeiten = liste[0]?.hourly?.time;
  if (liste.length !== g.lat.length || !zeiten?.length) throw new Error("Open-Meteo: Bewölkung unvollständig");
  // Fehlende Werte gelten als bedeckt: lieber kein Nordlicht versprechen
  const werte = zeiten.map((_, t) => liste.map((e) => e.hourly?.cloud_cover?.[t] ?? 100));
  return { zeiten, lat0: GITTER.lat0, lng0: GITTER.lng0, dlat: GITTER.dlat, dlng: GITTER.dlng, ny: g.ny, nx: g.nx, werte };
});

// --- Stationsprognosen der Veðurstofa Íslands (Wolken und Meteogramm) ---
// Nicht jede Station hat eine Prognose: alle anfragen, die ohne Antwort fallen weg. In Blöcken, um den Dienst zu schonen.
export const ladeVedurPrognosen = () => dauerhaft("vedur-prognose", 3 * 3600_000, async (): Promise<VedurReihe[]> => {
  const orte = parseVedurOrte(await json(VEDUR_ORTE_URL));
  const nachId = new Map(orte.map((o) => [o.id, o]));
  const bloecke: number[][] = [];
  for (let a = 0; a < orte.length; a += 50) bloecke.push(orte.slice(a, a + 50).map((o) => o.id));
  const reihen: VedurReihe[] = [];
  for (let a = 0; a < bloecke.length; a += 4) {
    const antworten = await Promise.allSettled(bloecke.slice(a, a + 4).map(async (ids) => {
      const res = await holen(vedurPrognoseUrl(ids), "application/xml, text/xml, */*", 15000);
      if (!res.ok) throw new Error(`Wetteramt: HTTP ${res.status}`);
      return parseVedurPrognose(await res.text(), nachId);
    }));
    for (const x of antworten) if (x.status === "fulfilled") reihen.push(...x.value);
  }
  if (reihen.length < 10) throw new Error(`Wetteramt: nur ${reihen.length} Stationsprognosen`);
  return reihen;
});

/** Bewölkung aus den vedur.is-Stationen, stündlich ab heute 00 Uhr für 8 Tage */
export async function ladeVedurWolken(): Promise<Wolken> {
  const heute = Math.floor(Date.now() / 86_400_000) * 86_400_000;
  return wolkenRaster(await ladeVedurPrognosen(), gitterPunkte(), GITTER, heute, 192);
}

// --- Wolkenschichten für das Meteogramm (Open-Meteo; vedur.is liefert dort nur die Gesamtbewölkung) ---
export type Schichten = { zeit: number[]; tief: (number | null)[]; mittel: (number | null)[]; hoch: (number | null)[] };
export const ladeSchichten = () => dauerhaft("wolkenschichten", 3 * 3600_000, async (): Promise<Record<string, Schichten>> => {
  const roh = await json(`https://api.open-meteo.com/v1/forecast?latitude=${ORTE.map((o) => o.lat).join(",")}&longitude=${ORTE.map((o) => o.lng).join(",")}&hourly=cloud_cover_low,cloud_cover_mid,cloud_cover_high&forecast_days=8&timezone=GMT`);
  const liste = (Array.isArray(roh) ? roh : [roh]) as { hourly?: { time?: string[]; cloud_cover_low?: (number | null)[]; cloud_cover_mid?: (number | null)[]; cloud_cover_high?: (number | null)[] } }[];
  if (liste.length !== ORTE.length) throw new Error("Open-Meteo: Wolkenschichten unvollständig");
  return Object.fromEntries(ORTE.map((o, i) => {
    const h = liste[i].hourly;
    return [o.id, { zeit: (h?.time ?? []).map((t) => Date.parse(`${t}Z`)), tief: h?.cloud_cover_low ?? [], mittel: h?.cloud_cover_mid ?? [], hoch: h?.cloud_cover_high ?? [] }];
  }));
});
