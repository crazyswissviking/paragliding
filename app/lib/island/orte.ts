// Orte, an denen auf der Karte ein Wettersymbol erscheint (Prognose, Open-Meteo).
// Neue Orte einfach hier eintragen: id (eindeutig), Name, Breite, Länge.
export type Ort = { id: string; name: string; lat: number; lng: number };

export const ORTE: Ort[] = [
  { id: "reykjavik", name: "Reykjavík", lat: 64.1466, lng: -21.9426 },
  { id: "isafjordur", name: "Ísafjörður", lat: 66.0749, lng: -23.135 },
  { id: "akureyri", name: "Akureyri", lat: 65.6835, lng: -18.1105 },
  { id: "husavik", name: "Húsavík", lat: 66.0449, lng: -17.3389 },
  { id: "egilsstadir", name: "Egilsstaðir", lat: 65.2669, lng: -14.3948 },
  { id: "hofn", name: "Höfn", lat: 64.2539, lng: -15.2082 },
  { id: "vik", name: "Vík í Mýrdal", lat: 63.4186, lng: -19.006 },
];
