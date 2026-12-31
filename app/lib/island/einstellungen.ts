// Schalter der Island-Wetterkarte, gesetzt unter Admin → Einstellungen (Tabelle "einstellungen", Wert als JSON).
export const ISLAND_KARTE_SCHLUESSEL = "island_karte";

export const KARTEN_STANDARD = {
  // beim Laden
  vollbild: true, // nur auf der Meteo-Seite
  gpsFokus: false, // auf den eigenen Standort zoomen
  abspielen: false,
  standort: true,
  wind: true,
  regen: false,
  stationen: true,
  startplaetze: false,
  wetter: true, // Wettersymbole
  zeitleiste: true, // Computer
  zeitleisteHandy: false,
  prognose: false,
  legende: false,
  meterProSekunde: false,
  schatten: true, // Tag-Nacht-Schatten
  nordlicht: false,
  strassen: false,
  wolken: false,
  meteogramm: false,
  ansicht3d: false,
  // Knöpfe anzeigen
  wetterkarten: false, // Knopf «Wetterkarten» (Name aus der ersten Fassung, so gespeichert)
  kAbspielen: true,
  kGanzIsland: true,
  kStandort: true,
  kWind: true,
  kRegen: true,
  kStationen: true,
  kStartplaetze: true,
  kWetter: true,
  kZeitleiste: true,
  kPrognose: true,
  kLegende: true,
  kEinheit: true,
  kVollbild: true,
  kSchatten: true,
  kNordlicht: true,
  kStrassen: true,
  kWolken: true,
  kMeteogramm: true,
  k3d: true,
  kWebcams: true,
  kErdbeben: true,
  kIsobaren: true,
  kWarnungen: true,
  // Ebenen beim Laden
  warnungen: true, // Warndreiecke
  webcams: true,
  erdbeben: true,
  isobaren: true,
};

export type KartenEinstellungen = { [K in keyof typeof KARTEN_STANDARD]: boolean };

export function kartenEinstellungen(wert: string | null | undefined): KartenEinstellungen {
  const e: KartenEinstellungen = { ...KARTEN_STANDARD };
  try {
    const roh = JSON.parse(wert ?? "") as Record<string, unknown>;
    for (const k of Object.keys(e) as (keyof KartenEinstellungen)[]) if (typeof roh?.[k] === "boolean") e[k] = roh[k] as boolean;
  } catch { /* noch nichts gespeichert */ }
  return e;
}
