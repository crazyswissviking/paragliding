// Holt ein Webcam-Standbild, verkleinert es und berechnet die Kennzahlen. Das Bild selbst wird nirgends gespeichert.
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

export async function analysiereKamera(k: Kamera, jetztMs: number, holer: BildHolerFn = standardBildHoler): Promise<KameraErgebnis> {
  const basis = { id: k.id, name: k.name, hoehe: k.hoehe, seite: k.seite, quelle: k.quelle };
  const leer = { klasse: null, sicherheit: 0, grund: "", merkmale: null, bildAlterMin: null };
  const abbruch = new AbortController();
  const timer = setTimeout(() => abbruch.abort(), ZEITLIMIT_MS);
  try {
    const r = await holer(k.url, abbruch.signal);
    if (r.status < 200 || r.status >= 300) return { ...basis, ...leer, ok: false, fehler: `HTTP ${r.status}` };
    if (!/^image\//i.test(r.typ)) return { ...basis, ...leer, ok: false, fehler: "kein Bild" };
    // Erst auf 960 Pixel Breite verkleinern (schnell, auch bei grossen Bildern), dann Kennzahlen berechnen
    const sharp = (await import("sharp")).default; // erst bei Bedarf laden: fehlt sharp, scheitert nur die Bildanalyse, nicht die ganze Route
    const { data, info } = await sharp(r.daten, { failOn: "none", limitInputPixels: 60_000_000 })
      .rotate()
      .resize({ width: 960, withoutEnlargement: true })
      .removeAlpha()
      .toColourspace("srgb")
      .raw()
      .toBuffer({ resolveWithObject: true });
    const a = analysiereRGBA(data, info.width, info.height, 3);
    const t = r.geaendert ? Date.parse(r.geaendert) : NaN;
    return {
      ...basis,
      ok: true,
      klasse: a.klasse,
      sicherheit: Math.round(a.sicherheit * 100) / 100,
      grund: a.grund,
      merkmale: a.merkmale,
      bildAlterMin: Number.isFinite(t) ? Math.max(0, Math.round((jetztMs - t) / 60000)) : null,
    };
  } catch (e) {
    const text = e instanceof Error ? (e.name === "AbortError" ? "Zeitüberschreitung" : e.message) : "Fehler";
    return { ...basis, ...leer, ok: false, fehler: text.slice(0, 100) };
  } finally {
    clearTimeout(timer);
  }
}

// Mehrere Kameras mit begrenzter Gleichzeitigkeit abarbeiten (schont Server und Arbeitsspeicher)
export async function analysiereAlle(kameras: Kamera[], jetztMs: number, holer: BildHolerFn = standardBildHoler, gleichzeitig = 6): Promise<KameraErgebnis[]> {
  const ergebnis: KameraErgebnis[] = new Array(kameras.length);
  let naechste = 0;
  const arbeiter = Array.from({ length: Math.min(gleichzeitig, kameras.length) }, async () => {
    while (naechste < kameras.length) {
      const i = naechste++;
      ergebnis[i] = await analysiereKamera(kameras[i], jetztMs, holer);
    }
  });
  await Promise.all(arbeiter);
  return ergebnis;
}
