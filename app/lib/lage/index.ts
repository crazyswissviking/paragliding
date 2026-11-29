// Abruf der MeteoSchweiz-Produkte (feste Dateipfade der Website, versioniert über versions.json).
// Kein offizieller API-Vertrag: Pfade können sich ändern → jeder Teil fällt einzeln aus, der Rest bleibt nutzbar.
import { holeJson, holeText, standardHoler, type Holer } from "../messnetz/holen";
import { parseSondierung, parseTextprodukt } from "./parse";
import type { LageDaten, Sondierung } from "./typen";

export const BASIS = "https://www.meteoschweiz.admin.ch/product/output";
export const ZWISCHENSPEICHER_MS = 10 * 60 * 1000;

type Versionen = Record<string, string>;
type Sondierungen = { timestamp: number; measurements: { path: string; name: string; type: string }[] }[];

const VERSION = /^\d{8}_\d{4}$/;

export function gueltigeVersion(v: string | undefined): string | null {
  return v && VERSION.test(v) ? v : null;
}

async function textprodukt(holer: Holer, v: Versionen, key: string) {
  const ver = gueltigeVersion(v[key]);
  if (!ver) throw new Error(`keine Version für ${key}`);
  return parseTextprodukt(await holeText(holer, `${BASIS}/${key}/version__${ver}/textproduct_de.xhtml`));
}

async function sondierung(holer: Holer, v: Versionen, station: string): Promise<Sondierung> {
  const verDec = gueltigeVersion(v["radio-soundings/decoded"]);
  if (!verDec) throw new Error("keine Version für radio-soundings/decoded");
  const liste = await holeJson<Sondierungen>(holer, `${BASIS}/radio-soundings/decoded/version__${verDec}/data.json`);
  // jüngste Sondierung der Station
  const kandidaten = liste
    .map((e) => ({ t: e.timestamp, m: e.measurements.find((x) => x.name === station && x.type === "txt") }))
    .filter((e): e is { t: number; m: { path: string; name: string; type: string } } => !!e.m && /^[a-z-]+\/[\w.-]+\.txt$/.test(e.m.path))
    .sort((a, b) => b.t - a.t);
  // falls die jüngste Datei nicht lesbar ist, die vorherige versuchen
  let letzterFehler = "keine Sondierung gefunden";
  for (const k of kandidaten.slice(0, 2)) {
    try {
      const s = parseSondierung(await holeText(holer, `${BASIS}/radio-soundings/decoded/version__${verDec}/${k.m.path}`));
      if (!s) {
        letzterFehler = "Sondierung nicht lesbar";
        continue;
      }
      const verEma = gueltigeVersion(v["radio-soundings/emagram"]);
      const pdf = verEma ? `${BASIS}/radio-soundings/emagram/version__${verEma}/${k.m.path.replace("radio-soundings_decoded_", "radio-soundings_emagram_").replace(/\.txt$/, ".pdf")}` : null;
      return { ...s, pdfUrl: pdf };
    } catch (e) {
      letzterFehler = e instanceof Error ? e.message : String(e);
    }
  }
  throw new Error(letzterFehler);
}

export async function ladeLage(holer: Holer = standardHoler): Promise<LageDaten> {
  const fehler: LageDaten["fehler"] = [];
  const out: LageDaten = { lage: null, nord: null, ausblick: null, karte: null, sondierung: null, fehler, abgerufen: new Date().toISOString() };
  let v: Versionen;
  try {
    v = await holeJson<Versionen>(holer, `${BASIS}/versions.json`);
  } catch (e) {
    fehler.push({ quelle: "versions.json", text: e instanceof Error ? e.message : String(e) });
    return out;
  }
  const aufgaben: [string, () => Promise<void>][] = [
    ["Allgemeine Lage", async () => void (out.lage = await textprodukt(holer, v, "generalsituation/text/de"))],
    ["Prognose Nordschweiz", async () => void (out.nord = await textprodukt(holer, v, "weather-report/de/north"))],
    ["Ausblick Nordschweiz", async () => void (out.ausblick = await textprodukt(holer, v, "weather-outlook/de/north"))],
    ["Sondierung Payerne", async () => void (out.sondierung = await sondierung(holer, v, "payerne"))],
    [
      "Frontenkarte",
      async () => {
        const ver = gueltigeVersion(v["generalsituation/map/de"]);
        if (!ver) throw new Error("keine Version für generalsituation/map/de");
        out.karte = { url: `/api/lagekarte?v=${ver}`, version: ver };
      },
    ],
  ];
  await Promise.all(
    aufgaben.map(async ([quelle, f]) => {
      try {
        await f();
      } catch (e) {
        fehler.push({ quelle, text: e instanceof Error ? e.message : String(e) });
      }
    }),
  );
  return out;
}

let speicher: { zeit: number; wert: LageDaten } | null = null;

export async function ladeLageZwischengespeichert(holer: Holer = standardHoler): Promise<LageDaten> {
  if (speicher && Date.now() - speicher.zeit < ZWISCHENSPEICHER_MS) return speicher.wert;
  const wert = await ladeLage(holer);
  // nur zwischenspeichern, wenn etwas angekommen ist
  if (wert.lage || wert.nord || wert.sondierung || wert.karte) speicher = { zeit: Date.now(), wert };
  return wert;
}

export function _zuruecksetzen() {
  speicher = null;
}

// URL des Kartenbilds (für den Bild-Proxy)
export function karteUrl(version: string): string {
  return `${BASIS}/generalsituation/map/de/version__${version}/generalsituation_frontmap_de.png`;
}
