// Schalter der Island-Wetterkarte, gesetzt unter Admin → Einstellungen (Tabelle "einstellungen", Wert als JSON).
export const ISLAND_KARTE_SCHLUESSEL = "island_karte";

export type KartenEinstellungen = {
  vollbild: boolean; // beim Laden auf die ganze Seite (nur auf der Meteo-Seite)
  gpsFokus: boolean; // beim Laden auf den eigenen Standort zoomen
  wetterkarten: boolean; // Knopf «Wetterkarten» anzeigen
  warnungen: boolean; // Warndreiecke anzeigen
};

export const KARTEN_STANDARD: KartenEinstellungen = { vollbild: true, gpsFokus: false, wetterkarten: false, warnungen: true };

export function kartenEinstellungen(wert: string | null | undefined): KartenEinstellungen {
  const e = { ...KARTEN_STANDARD };
  try {
    const roh = JSON.parse(wert ?? "") as Record<string, unknown>;
    for (const k of Object.keys(e) as (keyof KartenEinstellungen)[]) if (typeof roh?.[k] === "boolean") e[k] = roh[k] as boolean;
  } catch { /* noch nichts gespeichert */ }
  return e;
}
