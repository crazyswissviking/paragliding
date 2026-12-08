// Nebel-Vorschau: Kameras analysieren, Stationen/Lage/Modell dazunehmen, auswerten. 10 Minuten zwischengespeichert.
import { querschnitteAus } from "./querschnitt";
import { ladeLageZwischengespeichert } from "../lage";
import type { LageDaten } from "../lage/typen";
import { ladeMessnetzZwischengespeichert } from "../messnetz";
import type { Station } from "../messnetz/typen";
import { werteAus } from "./auswertung";
import { analysiereAlle, standardBildHoler, type BildHolerFn } from "./bildholen";
import { KAMERAS } from "./kameras";
import { ladeModell, type ModellDaten } from "./modell";
import type { Kamera, NebelAntwort } from "./typen";

export const ZWISCHENSPEICHER_MS = 10 * 60 * 1000;

export type Quellen = {
  bildHoler?: BildHolerFn;
  kameras?: Kamera[];
  stationen?: () => Promise<Station[]>;
  lage?: () => Promise<LageDaten>;
  modell?: () => Promise<ModellDaten>;
  jetztMs?: number;
};

const meldung = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 160);

export async function ladeNebel(q: Quellen = {}): Promise<NebelAntwort> {
  const jetztMs = q.jetztMs ?? Date.now();
  const fehler: NebelAntwort["fehler"] = [];
  const ladeStationen = q.stationen ?? (async () => (await ladeMessnetzZwischengespeichert()).antwort.stationen);
  const ladeLage = q.lage ?? ladeLageZwischengespeichert;
  const modellLader = q.modell ?? (() => ladeModell());

  const [kam, sta, lage, mod] = await Promise.allSettled([
    analysiereAlle(q.kameras ?? KAMERAS, jetztMs, q.bildHoler ?? standardBildHoler),
    ladeStationen(),
    ladeLage(),
    modellLader(),
  ]);
  const kameras = kam.status === "fulfilled" ? kam.value : [];
  if (kam.status === "rejected") fehler.push({ quelle: "Webcams", text: meldung(kam.reason) });
  const stationen = sta.status === "fulfilled" ? sta.value : [];
  if (sta.status === "rejected") fehler.push({ quelle: "Messnetz", text: meldung(sta.reason) });
  const lageDaten = lage.status === "fulfilled" ? lage.value : null;
  if (lage.status === "rejected") fehler.push({ quelle: "MeteoSchweiz", text: meldung(lage.reason) });
  const modell = mod.status === "fulfilled" ? mod.value : null;
  if (mod.status === "rejected") fehler.push({ quelle: "Modell (Open-Meteo)", text: meldung(mod.reason) });

  const ok = kameras.filter((k) => k.ok);
  const tag = ok.some((k) => k.klasse && k.klasse !== "dunkel");
  const hinweise: string[] = [
    "Die Webcam-Bilder werden nicht gespeichert und nicht angezeigt – es werden nur Kennzahlen (Helligkeit, Kontrast, Farbe) berechnet; zu jeder Kamera führt ein Link auf die Seite des Betreibers.",
    "Die Bildklassifizierung ist eine Faustregel: Schneeflächen können wie Nebelmeer aussehen, Gegenlicht und Regentropfen auf der Linse stören. Kamerahöhen sind gerundet.",
  ];
  if (kameras.length && !tag) hinweise.push("Nachts oder in der Dämmerung liefern die Webcams keine verwertbaren Bilder – dann stützt sich die Jetzt-Lage auf Messstationen und Modell.");
  if (kameras.length && ok.length < kameras.length) hinweise.push(`${kameras.length - ok.length} von ${kameras.length} Webcams waren nicht abrufbar.`);

  const regionen = werteAus({ kameras, stationen, lage: lageDaten, modell, jetztMs });
  let querschnitte: NebelAntwort["querschnitte"] = [];
  try {
    querschnitte = querschnitteAus({ lage: lageDaten, modell, thun: regionen.find((r) => r.id === "thun") ?? null, jetztMs });
  } catch (err) {
    fehler.push({ quelle: "Querschnitt", text: meldung(err) });
  }

  return {
    regionen,
    querschnitte,
    kameras,
    hinweise,
    abgerufen: new Date(jetztMs).toISOString(),
    tag,
    fehler,
  };
}

let speicher: { zeit: number; wert: NebelAntwort } | null = null;

export async function ladeNebelZwischengespeichert(): Promise<NebelAntwort> {
  if (speicher && Date.now() - speicher.zeit < ZWISCHENSPEICHER_MS) return speicher.wert;
  const wert = await ladeNebel();
  // nur merken, wenn mindestens Kameras oder Modell etwas geliefert haben
  if (wert.kameras.some((k) => k.ok) || wert.regionen.some((r) => r.nacht)) speicher = { zeit: Date.now(), wert };
  return wert;
}

export function _zuruecksetzen() {
  speicher = null;
}
