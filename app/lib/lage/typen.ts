// Daten der MeteoSchweiz-Website: Lagetext, Nordschweiz-Prognose, Frontenkarte, Payerne-Sondierung.
// Quelle: MeteoSchweiz (https://www.meteoschweiz.admin.ch)
export type Zahl = number | null;

// Eine Messstufe der Radiosondierung
export type Stufe = {
  p: number; // hPa
  h: number; // m ü. M. (geopotentiell)
  t: Zahl; // °C
  td: Zahl; // Taupunkt °C
  dir: Zahl; // Windrichtung, Grad (Herkunft)
  kt: Zahl; // Windgeschwindigkeit, Knoten
};

export type Sondierung = {
  station: string; // "PAYERNE (06610)"
  zeit: string; // ISO, UTC
  stufen: Stufe[]; // vom Boden nach oben
  pdfUrl: string | null; // Emagramm als PDF bei MeteoSchweiz
};

export type Abschnitt = { titel: string | null; absaetze: string[] };
export type Textprodukt = { titel: string | null; aktualisiert: string | null; abschnitte: Abschnitt[] };

export type LageDaten = {
  lage: Textprodukt | null; // Allgemeine Lage
  nord: Textprodukt | null; // Prognose Deutschschweiz (Nordschweiz)
  ausblick: Textprodukt | null; // mögliche Entwicklung der nächsten Woche
  karte: { url: string; version: string } | null; // Frontenkarte (über /api/lagekarte)
  sondierung: Sondierung | null;
  fehler: { quelle: string; text: string }[];
  abgerufen: string; // ISO
};
