// Holt ein Webcam-Standbild, verkleinert es und berechnet die Kennzahlen. Das Bild selbst wird nirgends gespeichert.
import { decode } from "jpeg-js";
import { analysiereRGBA } from "./bild";
import type { Kamera, KameraErgebnis } from "./typen";

const MAX_BYTES = 12 * 1024 * 1024;
const ZEITLIMIT_MS = 12000;
const KENNUNG = "VikingFly-Nebelvorschau/1.0 (Gleitschirm-Club Berner Oberland; vikingfly.ch; ein Abruf je Kamera alle 10 Minuten)";

export type BildHolerFn = (url: string, signal: AbortSignal) => Promise<{ status: number; typ: string; daten: Uint8Array; geaendert: string | null }>;

export const standardBildHoler: BildHolerFn = async (url, signal) => {
  const res = await fetch(url, { signal, headers: { "User-Agent": KENNUNG, Accept: "image/jpeg,image/*;q=0.8" }, cache: "no-store" });
  const typ = res.headers.get("content-type") ?? "";
  const laenge = Number(res.headers.get("content-length") ?? 0);
  if (laenge > MAX_BYTES) throw new Error("Bild zu gross");
  const daten = new Uint8Array(await res.arrayBuffer());
  if (daten.byteLength > MAX_BYTES) throw new Error("Bild zu gross");
  return { status: res.status, typ, daten, geaendert: res.headers.get("last-modified") };
};

// Roundshot-Kameras: Die Seite «<name>.roundshot.com» veröffentlicht eine structure.json mit allen Aufnahmen.
// Daraus wird die jüngste fertige Aufnahme in kleiner Auflösung (ein Achtel, ca. 2000 px breit) gewählt.
// Der Zeitstempel (datetime) ist die Ortszeit, als UTC geschrieben (passt zum Ordnernamen «2026-12-07/16-00-00»).
const zuerichJetzt = (ms: number) => Date.parse(new Date(ms).toLocaleString("sv-SE", { timeZone: "Europe/Zurich" }).replace(" ", "T") + "Z");

export async function bildAdresse(k: Kamera, holer: BildHolerFn, signal: AbortSignal, jetztMs = Date.now()): Promise<{ url: string; alterMin: number | null }> {
  if (!k.struktur) return { url: k.url, alterMin: null };
  const r = await holer(k.struktur, signal);
  if (r.status < 200 || r.status >= 300) throw new Error(`Struktur HTTP ${r.status}`);
  const j = JSON.parse(new TextDecoder().decode(r.daten)) as { images?: { datetime?: number; status?: string; structure?: Record<string, { url_full?: string }> }[] };
  const fertig = (j.images ?? []).filter((i) => (i.status ?? "finished") === "finished" && i.structure);
  fertig.sort((a, b) => (b.datetime ?? 0) - (a.datetime ?? 0));
  const neu = fertig[0];
  const st = neu?.structure;
  const url = st?.oneeighth?.url_full ?? st?.quarter?.url_full ?? st?.thumbnail?.url_full;
  if (!url) throw new Error("keine Aufnahme in structure.json");
  const u = new URL(url);
  if (u.protocol !== "https:" || !/(^|\.)roundshot\.com$/.test(u.hostname)) throw new Error("unerwartete Bildadresse");
  const alterMin = neu.datetime ? Math.max(0, Math.round((zuerichJetzt(jetztMs) - neu.datetime * 1000) / 60000)) : null;
  return { url: u.toString(), alterMin };
}

// Ältere Bilder (Kamera ausgefallen) würden ein falsches Bild der Lage zeichnen und werden nicht verwendet
export const MAX_ALTER_MIN = 180;

export async function analysiereKamera(k: Kamera, jetztMs: number, holer: BildHolerFn = standardBildHoler): Promise<KameraErgebnis> {
  const basis = { id: k.id, name: k.name, hoehe: k.hoehe, lat: k.lat, lng: k.lng, seite: k.seite, quelle: k.quelle };
  const leer = { klasse: null, himmel: null, sicherheit: 0, grund: "", merkmale: null, bildAlterMin: null };
  const abbruch = new AbortController();
  const timer = setTimeout(() => abbruch.abort(), ZEITLIMIT_MS);
  try {
    const { url, alterMin } = await bildAdresse(k, holer, abbruch.signal, jetztMs);
    if (alterMin != null && alterMin > MAX_ALTER_MIN) return { ...basis, ...leer, bildAlterMin: alterMin, ok: false, fehler: `Bild veraltet (${Math.round(alterMin / 60)} Std.)` };
    const r = await holer(url, abbruch.signal);
    if (r.status < 200 || r.status >= 300) return { ...basis, ...leer, ok: false, fehler: `HTTP ${r.status}` };
    if (!/^image\//i.test(r.typ)) return { ...basis, ...leer, ok: false, fehler: "kein Bild" };
    if (r.daten.length < 4 || r.daten[0] !== 0xff || r.daten[1] !== 0xd8) return { ...basis, ...leer, ok: false, fehler: "kein JPEG" };
    // Reiner JavaScript-Decoder (keine native Bibliothek nötig, läuft überall); Kennzahlen entstehen aus einem 96×54-Raster
    const bild = decode(r.daten, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 40, maxMemoryUsageInMB: 512 });
    const a = analysiereRGBA(bild.data, bild.width, bild.height, 4);
    const t = r.geaendert ? Date.parse(r.geaendert) : NaN;
    const alter = alterMin ?? (Number.isFinite(t) ? Math.max(0, Math.round((jetztMs - t) / 60000)) : null);
    if (alter != null && alter > MAX_ALTER_MIN) return { ...basis, ...leer, bildAlterMin: alter, ok: false, fehler: `Bild veraltet (${Math.round(alter / 60)} Std.)` };
    return {
      ...basis,
      ok: true,
      klasse: a.klasse,
      himmel: a.himmel,
      sicherheit: Math.round(a.sicherheit * 100) / 100,
      grund: a.grund,
      merkmale: a.merkmale,
      bildAlterMin: alter,
    };
  } catch (e) {
    const text = e instanceof Error ? (e.name === "AbortError" ? "Zeitüberschreitung" : e.message) : "Fehler";
    return { ...basis, ...leer, ok: false, fehler: text.slice(0, 100) };
  } finally {
    clearTimeout(timer);
  }
}

// Mehrere Kameras mit begrenzter Gleichzeitigkeit abarbeiten (schont Server und Arbeitsspeicher)
export async function analysiereAlle(kameras: Kamera[], jetztMs: number, holer: BildHolerFn = standardBildHoler, gleichzeitig = 6, budgetMs = 40000): Promise<KameraErgebnis[]> {
  const ergebnis: KameraErgebnis[] = new Array(kameras.length);
  const ende = Date.now() + budgetMs;
  let naechste = 0;
  const arbeiter = Array.from({ length: Math.min(gleichzeitig, kameras.length) }, async () => {
    while (naechste < kameras.length) {
      const i = naechste++;
      const k = kameras[i];
      // Reicht die Zeit nicht mehr, wird der Rest übersprungen, damit die Antwort nicht ins Zeitlimit der Funktion läuft
      ergebnis[i] = Date.now() > ende
        ? { id: k.id, name: k.name, hoehe: k.hoehe, lat: k.lat, lng: k.lng, seite: k.seite, quelle: k.quelle, ok: false, fehler: "übersprungen (Zeitbudget)", klasse: null, himmel: null, sicherheit: 0, grund: "", merkmale: null, bildAlterMin: null }
        : await analysiereKamera(k, jetztMs, holer);
    }
  });
  await Promise.all(arbeiter);
  return ergebnis;
}
