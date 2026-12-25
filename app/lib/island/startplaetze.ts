// Gleitschirm-Startplätze Island. Zusammengestellt von Denis (PGICE, hopp.la/ice), gleitschirmreisen.de. Stand der Quelle: April 2020.
// Richtungen: Wind AUS dieser Richtung (0 = N, 1 = NNO, 2 = NO … 15 = NNW, im Uhrzeigersinn).
// Diese Liste ist die Rückfallebene. Gepflegt werden die Startplätze in Supabase (island_startplaetze) unter /admin/startplaetze.
export type Startplatz = {
  name: string; lat: number; lng: number; richtungen: number[];
  beschreibung?: string | null; beschreibung_en?: string | null; beschreibung_is?: string | null;
  schwierigkeit?: "leicht" | "mittel" | "schwer" | null; hoehe?: number | null;
  zustieg?: string | null; parkplatz?: string | null; park_lat?: number | null; park_lng?: number | null;
  landeplatz?: string | null; gefahren?: string | null; bilder?: string[] | null;
  max_wind?: number | null; max_boe?: number | null; // km/h
  geprueft_am?: string | null;
};
export const STARTPLATZ_FELDER = "name,lat,lng,richtungen,beschreibung,beschreibung_en,beschreibung_is,schwierigkeit,hoehe,zustieg,parkplatz,park_lat,park_lng,landeplatz,gefahren,bilder,max_wind,max_boe,geprueft_am";
export type WindWert = { wind: number; boe: number | null; richtung: number };
// 0 = passt, 1 = Richtung passt, aber zu stark, 2 = Richtung passt nicht, 3 = kein Windwert
export type StartStatus = 0 | 1 | 2 | 3;

// Grenzen für «passt» (m/s): eher vorsichtig, 7 m/s = 25 km/h, 10 m/s = 36 km/h
export const MAX_WIND = 7;
export const MAX_BOE = 10;

// Grenzen eines Startplatzes in m/s (eigene Werte in km/h, sonst Standard)
export const grenzen = (sp: Startplatz) => ({ wind: sp.max_wind ? sp.max_wind / 3.6 : MAX_WIND, boe: sp.max_boe ? sp.max_boe / 3.6 : MAX_BOE });

export function startStatus(richtungen: number[], w: WindWert | null, g = { wind: MAX_WIND, boe: MAX_BOE }): StartStatus {
  if (!w) return 3;
  // Ein Sektor ist 22,5° breit; etwas Spielraum bis zur Mitte des Nachbarsektors
  const passt = richtungen.some((r) => Math.abs(((w.richtung - r * 22.5 + 540) % 360) - 180) <= 22.5);
  if (!passt) return 2;
  return w.wind > g.wind || (w.boe ?? 0) > g.boe ? 1 : 0;
}

export function distanzKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const r = Math.PI / 180;
  return Math.hypot((bLng - aLng) * r * Math.cos(((aLat + bLat) / 2) * r), (bLat - aLat) * r) * 6371;
}

export const STARTPLAETZE: Startplatz[] = [
  { name: "Armannsfell", lat: 64.308, lng: -21.0622, richtungen: [7, 8, 9] },
  { name: "Arnarnes við Skutulsfjörð", lat: 66.0847, lng: -23.0567, richtungen: [13, 14, 15] },
  { name: "Arnarstapi", lat: 64.8363, lng: -23.4766, richtungen: [7, 8] },
  { name: "Asfjall (Hafnarfjörður)", lat: 64.0501, lng: -21.9407, richtungen: [14] },
  { name: "Asklif near Egilsstaðir", lat: 65.197, lng: -14.6148, richtungen: [5] },
  { name: "Bjólfur, Seyðisfjörður", lat: 65.2648, lng: -14.0405, richtungen: [4] },
  { name: "Blafjoll", lat: 63.9879, lng: -21.6132, richtungen: [12, 13, 14] },
  { name: "Bolungavik", lat: 66.1476, lng: -23.2591, richtungen: [2] },
  { name: "Bugsmúli, Gamlavík", lat: 64.8973, lng: -23.7458, richtungen: [0, 1] },
  { name: "Burfell", lat: 64.0824, lng: -19.8154, richtungen: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] },
  { name: "Burfell, Grimsnes", lat: 64.0895, lng: -20.9283, richtungen: [4, 10] },
  { name: "Bæjarfjall - Húsafelli", lat: 64.6902, lng: -20.9087, richtungen: [0] },
  { name: "Dimmikrokur", lat: 63.5775, lng: -19.8096, richtungen: [8, 9] },
  { name: "Djupvegur - Hnifsdal", lat: 66.1207, lng: -23.1267, richtungen: [2, 4, 6] },
  { name: "Djupvegur 2", lat: 66.1362, lng: -23.1568, richtungen: [2] },
  { name: "Drangshlíðarfjall", lat: 63.5274, lng: -19.5614, richtungen: [7, 8, 9] },
  { name: "Draugahlíðar", lat: 64.0516, lng: -21.497, richtungen: [14] },
  { name: "Dynjandi", lat: 65.7741, lng: -23.1731, richtungen: [12] },
  { name: "Egilsstaðir, Fjarðarheiði", lat: 65.2803, lng: -14.2845, richtungen: [12] },
  { name: "Eilífsdalur Kjós", lat: 64.258, lng: -21.6506, richtungen: [0] },
  { name: "Esja - Þverfell", lat: 64.2156, lng: -21.7385, richtungen: [8, 9, 10] },
  { name: "Esjan 1", lat: 64.2148, lng: -21.7232, richtungen: [8, 9, 10] },
  { name: "Esjan 3", lat: 64.2658, lng: -21.8199, richtungen: [10, 11, 12] },
  { name: "Esjan Kjos", lat: 64.266, lng: -21.5002, richtungen: [2] },
  { name: "Eyjafell - Kjos", lat: 64.2979, lng: -21.5197, richtungen: [15] },
  { name: "Eyjafjöll - Seljalandsfoss", lat: 63.5803, lng: -19.8768, richtungen: [9] },
  { name: "Eyrarfjall - Efrihlíd", lat: 64.3193, lng: -21.7268, richtungen: [14, 15] },
  { name: "Falkafell", lat: 65.6507, lng: -18.141, richtungen: [3, 4, 5] },
  { name: "Festarfjall", lat: 63.8573, lng: -22.3397, richtungen: [10] },
  { name: "Fljótshlíð - Hella", lat: 63.7266, lng: -19.9437, richtungen: [8, 9] },
  { name: "Flókadalur", lat: 64.5975, lng: -21.4966, richtungen: [0, 1, 15] },
  { name: "Fnjoskardalur", lat: 65.5482, lng: -17.6348, richtungen: [10, 11] },
  { name: "Geitahlíð við Krísuvík", lat: 63.8672, lng: -22.0139, richtungen: [9, 12, 13] },
  { name: "Gerðafjall", lat: 64.8751, lng: -18.0025, richtungen: [9] },
  { name: "Grenivík", lat: 65.9401, lng: -18.1913, richtungen: [12, 13, 14] },
  { name: "Grimarsfell - Flatafell", lat: 64.17, lng: -21.5269, richtungen: [2] },
  { name: "Grímsmúli", lat: 64.7087, lng: -21.9548, richtungen: [12] },
  { name: "Hafnarfjall by Siglufjörður", lat: 66.1514, lng: -18.927, richtungen: [4, 5] },
  { name: "Hafrafell 1", lat: 64.1369, lng: -21.653, richtungen: [12, 13, 14] },
  { name: "Hafrafell 3", lat: 64.1399, lng: -21.6541, richtungen: [12] },
  { name: "Hafralækjarbunga", lat: 65.8703, lng: -17.4748, richtungen: [2, 3] },
  { name: "Haukadalsalda", lat: 63.9665, lng: -19.9462, richtungen: [12, 14] },
  { name: "Helgafell, Mosfellsdalinn", lat: 64.1752, lng: -21.643, richtungen: [1, 2] },
  { name: "Hengill", lat: 64.0843, lng: -21.3138, richtungen: [14] },
  { name: "Herdísarvík - Einarsreitur", lat: 63.8795, lng: -21.7247, richtungen: [7, 8] },
  { name: "Herdísarvík - Langabrekka", lat: 63.8898, lng: -21.6539, richtungen: [7, 8, 9] },
  { name: "Herdísarvík - Stebbastaður", lat: 63.873, lng: -21.8739, richtungen: [7] },
  { name: "Hjörleifshöfði", lat: 63.4177, lng: -18.7535, richtungen: [7, 8, 9, 10] },
  { name: "Hlíðarendi", lat: 63.9057, lng: -21.4548, richtungen: [10] },
  { name: "Hlíðarfjall", lat: 65.6711, lng: -18.2476, richtungen: [4] },
  { name: "Husavik, View point", lat: 66.0377, lng: -17.3459, richtungen: [13] },
  { name: "Husavikurfjall", lat: 66.0473, lng: -17.3007, richtungen: [10] },
  { name: "Hvalfell Botnsdal Hvalfirði", lat: 64.3845, lng: -21.2535, richtungen: [12] },
  { name: "Háabrún Tungudal Ísafirði", lat: 66.0626, lng: -23.2239, richtungen: [7, 8] },
  { name: "Háfell", lat: 63.4424, lng: -18.8619, richtungen: [4, 6] },
  { name: "Háls á Kinn", lat: 65.8434, lng: -17.5586, richtungen: [4] },
  { name: "Húnaver", lat: 65.5221, lng: -19.8059, richtungen: [0, 4, 8, 12] },
  { name: "Ingidalur", lat: 65.9326, lng: -23.5732, richtungen: [9] },
  { name: "Ingidalur 2", lat: 65.9188, lng: -23.5272, richtungen: [10] },
  { name: "Ingolfsfjall", lat: 63.9645, lng: -21.0656, richtungen: [8, 12] },
  { name: "Ingolfsfjall 1", lat: 63.9615, lng: -21.0736, richtungen: [8, 12] },
  { name: "Ingolfsfjall 2", lat: 63.9758, lng: -21.0006, richtungen: [4] },
  { name: "Kambar", lat: 64.0046, lng: -21.2419, richtungen: [4] },
  { name: "Landmannalaugar", lat: 63.9958, lng: -19.0632, richtungen: [7, 8, 9] },
  { name: "Laufás", lat: 65.8865, lng: -18.0643, richtungen: [12] },
  { name: "Laugar í Sælingsdal", lat: 65.2418, lng: -21.8156, richtungen: [4] },
  { name: "Laugarvatnsfjall", lat: 64.2294, lng: -20.7651, richtungen: [6, 9] },
  { name: "Lokufjall", lat: 64.2948, lng: -21.785, richtungen: [14] },
  { name: "Lundarbrekka", lat: 65.596, lng: -17.529, richtungen: [3, 4] },
  { name: "Lundareykjadalur", lat: 64.5584, lng: -21.5417, richtungen: [1] },
  { name: "Lágafell", lat: 64.3509, lng: -21.9442, richtungen: [14] },
  { name: "Lágafell", lat: 64.3445, lng: -20.9689, richtungen: [14, 15] },
  { name: "Mattahorn by Vifilfell", lat: 64.0429, lng: -21.5358, richtungen: [0, 1, 2] },
  { name: "Midfell vid Thingvallavatn", lat: 64.1802, lng: -21.0467, richtungen: [5, 13] },
  { name: "Miðdalsfjall", lat: 64.2696, lng: -20.6546, richtungen: [9, 10] },
  { name: "Mosfell", lat: 64.1943, lng: -21.6341, richtungen: [12] },
  { name: "Mosfell - Grimsnes", lat: 64.1412, lng: -20.5997, richtungen: [4, 13] },
  { name: "Nefið", lat: 65.5839, lng: -17.9997, richtungen: [0, 1, 15] },
  { name: "Nesjavallavirkjun", lat: 64.1135, lng: -21.2794, richtungen: [4] },
  { name: "Nesjavellir", lat: 64.1242, lng: -21.3132, richtungen: [12] },
  { name: "Nesjavellir - Farmers", lat: 64.1153, lng: -21.2604, richtungen: [4, 5] },
  { name: "Njardvik / Borgarfirði Eystri", lat: 65.5519, lng: -13.9388, richtungen: [14, 15] },
  { name: "Núpakambur", lat: 63.4591, lng: -18.8668, richtungen: [4, 5] },
  { name: "Oddskard", lat: 65.0654, lng: -13.9216, richtungen: [8, 9] },
  { name: "Onundarfjordur", lat: 66.0127, lng: -23.3846, richtungen: [14] },
  { name: "Onundarfjordur 2", lat: 65.981, lng: -23.409, richtungen: [0] },
  { name: "Petursey a Solheimasandi", lat: 63.4658, lng: -19.2703, richtungen: [0, 4, 8, 12] },
  { name: "Reykjafell", lat: 64.1574, lng: -21.6244, richtungen: [12, 13] },
  { name: "Reynisfjall East", lat: 63.4143, lng: -19.0231, richtungen: [4, 5] },
  { name: "Reynisfjall West", lat: 63.4053, lng: -19.0364, richtungen: [12] },
  { name: "Reyðarbarmur Lyngdalsh.", lat: 64.2133, lng: -20.9021, richtungen: [5, 6] },
  { name: "Sandfell", lat: 64.0356, lng: -21.6114, richtungen: [1, 2] },
  { name: "Sauðárkrókur", lat: 65.7638, lng: -19.6619, richtungen: [3] },
  { name: "Seljalandsfoss", lat: 63.6189, lng: -19.9833, richtungen: [12] },
  { name: "Sieðisholar", lat: 64.06, lng: -20.8448, richtungen: [4] },
  { name: "Siglufjörður", lat: 66.01, lng: -18.7257, richtungen: [13, 14] },
  { name: "Skalafell", lat: 64.2401, lng: -21.4459, richtungen: [4, 5, 6] },
  { name: "Skarðsfjall", lat: 64.0202, lng: -20.1189, richtungen: [4, 5, 6] },
  { name: "Skarðsmýrarfjall", lat: 64.0514, lng: -21.3596, richtungen: [8, 12] },
  { name: "Skeljavik", lat: 66.1042, lng: -23.1147, richtungen: [4] },
  { name: "Skutulsfjordur", lat: 66.0512, lng: -23.1768, richtungen: [2] },
  { name: "Skógafoss", lat: 63.5316, lng: -19.5096, richtungen: [8, 9] },
  { name: "Snartastaðanúpur", lat: 66.3549, lng: -16.4707, richtungen: [2, 8, 12] },
  { name: "Stapafell", lat: 64.7721, lng: -23.6573, richtungen: [6, 8, 10] },
  { name: "Strutur", lat: 64.7471, lng: -20.6878, richtungen: [7, 15] },
  { name: "Sudureyri", lat: 66.1277, lng: -23.556, richtungen: [12] },
  { name: "Svínahlíð við Þingvallavatn", lat: 64.1844, lng: -21.2351, richtungen: [4, 5, 6] },
  { name: "Thingeyri", lat: 65.8756, lng: -23.5154, richtungen: [0] },
  { name: "Ulfarsfell", lat: 64.1516, lng: -21.7273, richtungen: [2, 3, 4, 12, 13, 14] },
  { name: "Ulfarsfell", lat: 64.147, lng: -21.7086, richtungen: [4, 5] },
  { name: "Undirhlisar", lat: 63.9927, lng: -21.8955, richtungen: [14] },
  { name: "Vaðlaheiði", lat: 65.7271, lng: -18.0168, richtungen: [12, 13] },
  { name: "Vaðlaheiði (neðri)", lat: 65.7344, lng: -17.9537, richtungen: [4] },
  { name: "Vifilsfell", lat: 64.0496, lng: -21.5566, richtungen: [4, 14] },
  { name: "Vörðufell á Skeiðum", lat: 64.0505, lng: -20.5657, richtungen: [6, 7, 8, 9, 10] },
  { name: "Vörðufell á Skeiðum Norð", lat: 64.0898, lng: -20.5239, richtungen: [3, 4] },
  { name: "Æsustaðafell", lat: 64.1694, lng: -21.6191, richtungen: [0, 1, 2] },
  { name: "Þakgil", lat: 63.5311, lng: -18.8945, richtungen: [6, 7] },
  { name: "Þorbjörn - Grindavik", lat: 63.8671, lng: -22.4334, richtungen: [0, 4, 8, 12] },
];
