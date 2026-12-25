// Orte, an denen auf der Karte ein Wettersymbol erscheint (Prognose, Open-Meteo).
// Neue Orte einfach eintragen: id (eindeutig), Name, Breite, Länge.
// Die Reihenfolge ist die Wichtigkeit: Liegen zwei Symbole auf der Karte zu nah beieinander, bleibt das weiter oben stehende sichtbar,
// das andere erscheint beim Hineinzoomen.
export type Ort = { id: string; name: string; lat: number; lng: number };

export const ORTE: Ort[] = [
  { id: "reykjavik", name: "Reykjavík", lat: 64.1466, lng: -21.9426 },
  { id: "akureyri", name: "Akureyri", lat: 65.6835, lng: -18.1105 },
  { id: "egilsstadir", name: "Egilsstaðir", lat: 65.2669, lng: -14.3948 },
  { id: "hofn", name: "Höfn", lat: 64.2539, lng: -15.2082 },
  { id: "isafjordur", name: "Ísafjörður", lat: 66.0749, lng: -23.135 },
  { id: "vik", name: "Vík í Mýrdal", lat: 63.4186, lng: -19.006 },
  { id: "myvatn", name: "Mývatn", lat: 65.6, lng: -16.99 },
  { id: "highlands", name: "Highlands (Hveravellir)", lat: 64.867, lng: -19.567 },
  { id: "askja", name: "Askja", lat: 65.033, lng: -16.75 },
  { id: "snaefellsnes", name: "Snæfellsnes (Grundarfjörður)", lat: 64.9217, lng: -23.2567 },
  { id: "jokulsarlon", name: "Jökulsárlón", lat: 64.0484, lng: -16.1796 },
  { id: "kirkjubaejarklaustur", name: "Kirkjubæjarklaustur", lat: 63.7869, lng: -18.0453 },
  { id: "selfoss", name: "Selfoss", lat: 63.9331, lng: -20.9971 },
  { id: "hella", name: "Hella", lat: 63.8333, lng: -20.4 },
  { id: "seljalandsfoss", name: "Seljalandsfoss", lat: 63.6156, lng: -19.9886 },
  { id: "keflavik", name: "Keflavík", lat: 64.0042, lng: -22.5614 },
];
