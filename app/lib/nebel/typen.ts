// Datenmodell der Nebel-Vorschau
import type { Himmel, Merkmale, Sichtklasse } from "./bild";
export type { Himmel };

export type RegionId = "thun" | "interlaken" | "simmental" | "lauterbrunnental" | "grindelwald";
export type Ampel = "gruen" | "gelb" | "orange" | "rot" | "unbekannt";

export type Kamera = {
  id: string;
  name: string;
  regionen: RegionId[];
  hoehe: number; // m ü. M. (gerundet/geschätzt)
  lat: number; // ungefähre Lage (±1 km), für die Nebelkarte
  lng: number;
  url: string; // direktes Standbild
  struktur?: string; // Roundshot: structure.json der Kamera (die Bildadresse wird daraus bestimmt)
  seite: string; // Webseite der Kamera (Link für Menschen)
  quelle: string; // Betreiber/Anbieter
};

export type KameraErgebnis = {
  id: string;
  name: string;
  hoehe: number;
  lat: number;
  lng: number;
  seite: string;
  quelle: string;
  ok: boolean;
  fehler?: string;
  klasse: Sichtklasse | null;
  himmel: Himmel | null; // Himmel im oberen Bilddrittel
  sicherheit: number;
  grund: string;
  merkmale: Merkmale | null;
  bildAlterMin: number | null; // aus Last-Modified, falls vorhanden
};

// Ein einzelner Beleg für die Nebellage (Kamera, Station, Sondierung)
export type Urteil = "nebel" | "ueber" | "frei" | "decke" | "dunst" | "keine";
export type Beleg = {
  typ: "kamera" | "station" | "sondierung" | "text" | "modell";
  name: string;
  hoehe: number | null;
  urteil: Urteil;
  text: string;
  link?: string;
  himmel?: Himmel | null; // nur Kameras
  lat?: number; // Lage für die Nebelkarte
  lng?: number;
};

export type Zeitfenster = {
  titel: string; // z. B. "Heute Nacht"
  ampel: Ampel;
  nebelStunden: number; // Stunden mit Nebelgefahr im Fenster
  stunden: number; // Stunden im Fenster
  beginn: string | null; // erste Nebelstunde (Ortszeit, HH:MM)
  text: string;
};

export type HimmelUrteil = {
  klasse: "blau" | "teils" | "bedeckt" | "gemischt" | "unklar";
  ueberNebel: boolean; // Aussage bezieht sich auf Kameras oberhalb der Nebelgrenze
  anzahl: number; // ausgewertete Kameras
  text: string;
};

export type RegionErgebnis = {
  id: RegionId;
  name: string;
  lat: number;
  lng: number;
  tal: number;
  startMin: number;
  radiusKm: number;
  ampelJetzt: Ampel;
  jetzt: {
    klasse: "nebel" | "decke" | "frei" | "unklar";
    titel: string;
    obergrenze: { von: number | null; bis: number | null } | null;
    text: string;
  };
  himmel: HimmelUrteil;
  belege: Beleg[];
  nacht: Zeitfenster | null;
  morgen: Zeitfenster | null;
  aufloesung: string | null; // geschätzte Auflösung am Folgetag
  prognoseObergrenze: { von: number | null; bis: number | null; quelle: string } | null;
  ampelMorgen: Ampel;
  flug: string[]; // Flug-Fazit (kurze Sätze)
};

import type { Querschnitt } from "./querschnitt";

export type NebelAntwort = {
  regionen: RegionErgebnis[];
  querschnitte: Querschnitt[]; // Querschnitt Thunersee je Zeitschritt
  kameras: KameraErgebnis[];
  hinweise: string[]; // Einschränkungen dieser Auswertung
  abgerufen: string; // ISO
  tag: boolean; // Kameras liefern verwertbare Tagesbilder
  fehler: { quelle: string; text: string }[];
};
