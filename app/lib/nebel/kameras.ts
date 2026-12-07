import type { Kamera } from "./typen";

// Webcams mit direktem Standbild (Adressen von den Kameraseiten der Ferienregion Interlaken).
// Höhen sind gerundete Schätzwerte der Kamerastandorte. Es werden nur Kennzahlen aus den Bildern berechnet;
// Bilder werden weder gespeichert noch angezeigt, die Kameraseiten sind verlinkt.
const S = "https://www.interlaken.swiss/webcam-1/";

export const KAMERAS: Kamera[] = [
  { id: "thun-stadt", name: "Thun Stadt", regionen: ["thun"], hoehe: 560, url: "https://www.zumzahnarzt.ch/images/Webcam/cam1/current.jpg", seite: S + "webcam-stadt-thun", quelle: "zumzahnarzt.ch" },
  { id: "thun-strandbad", name: "Strandbad Thun", regionen: ["thun"], hoehe: 560, url: "https://webcam.wsct.ch/thun.jpg", seite: S + "webcam-strandbad-thun-thunersee", quelle: "wsct.ch" },
  { id: "spiez-bucht", name: "Spiez Bucht", regionen: ["thun"], hoehe: 600, url: "https://storage.roundshot.com/641966b464bea6.24393207/bucht-spiez-1920x1080.jpg", seite: S + "webcam-spiez-bucht", quelle: "Roundshot" },
  { id: "gunten", name: "Gunten (Schönberg)", regionen: ["thun"], hoehe: 600, url: "https://storage.roundshot.com/6666c2df4d8d48.37009521/schoenberg-1920x1080.jpg", seite: S + "webcam-gunten-klinik-schoenberg", quelle: "Roundshot" },
  { id: "niesen", name: "Niesen (Richtung Thunersee)", regionen: ["thun"], hoehe: 2360, url: "https://www.niview.ch/webcam/upload/niview6/full_hd/niview6_full_hd.jpg", seite: S + "webcam-niesen-richtung-thunersee", quelle: "niview.ch" },
  { id: "interlaken-casino", name: "Interlaken Kursaal", regionen: ["interlaken"], hoehe: 570, url: "https://storage.roundshot.com/61794eae54e6a1.66682952/casino-interlaken-1920x1080.jpg", seite: S + "webcam-kursaalgarten-casino-interlaken", quelle: "Roundshot" },
  { id: "interlaken-hoehematte", name: "Interlaken Höhematte", regionen: ["interlaken"], hoehe: 565, url: "https://webcam-interlaken.ch/webcam/campic.jpg", seite: S + "webcam-interlaken-hoehematte", quelle: "webcam-interlaken.ch" },
  { id: "brienz", name: "Brienz (Richtung Interlaken)", regionen: ["interlaken"], hoehe: 565, url: "https://www.brienzerburli.ch/webcam/burli/webcam.jpg", seite: S + "webcam-brienz-richtung-interlaken", quelle: "brienzerburli.ch" },
  { id: "beatenberg", name: "Beatenberg (Dorf)", regionen: ["interlaken", "thun"], hoehe: 1150, url: "https://www.birkli.ch/webcam/bildgross/aktuell_gross.jpg", seite: S + "webcam-beatenberg-dorf-brikli", quelle: "birkli.ch" },
  { id: "harder-kulm", name: "Harder Kulm", regionen: ["interlaken"], hoehe: 1322, url: "https://storage2.roundshot.com/5ab8ba577a66e4.87843214/harder-kulm-1920x1080.jpg", seite: S + "webcam-harder-kulm", quelle: "Roundshot" },
  { id: "schynige-platte", name: "Schynige Platte", regionen: ["interlaken", "lauterbrunnental", "grindelwald"], hoehe: 1967, url: "https://storage.roundshot.com/5b07b425c33048.76749639/schynige-platte-1920x1080.jpg", seite: S + "webcam-schynige-platte", quelle: "Roundshot" },
  { id: "brienzer-rothorn", name: "Brienzer Rothorn", regionen: ["interlaken"], hoehe: 2350, url: "https://storage2.roundshot.com/60d59dd50e5817.58412601/brienzer-rothorn-1920x1080.jpg", seite: S + "webcam-brienzer-rothorn", quelle: "Roundshot" },
  { id: "stockhorn", name: "Stockhorn (Aussichtsplattform)", regionen: ["simmental", "thun"], hoehe: 2190, url: "https://wtvpict.feratel.com/picture/35/4250.jpeg", seite: S + "webcam-stockhorn-aussichtsplattform", quelle: "Feratel" },
  { id: "wiriehorn", name: "Wiriehorn (Sessellift)", regionen: ["simmental"], hoehe: 1900, url: "https://wiriehorn.panocloud.webcam/big_current1.jpg", seite: S + "webcam-wiriehorn-bergstation-sessellift", quelle: "Panocloud" },
  { id: "grimmialp", name: "Grimmialp (Eggli)", regionen: ["simmental"], hoehe: 1200, url: "https://www.prowebcam.ch/webcam/grimmialp/current/1600.jpg", seite: S + "webcam-grimmialp-restaurant-eggli", quelle: "prowebcam.ch" },
  { id: "allmendhubel", name: "Allmendhubel (Mürren)", regionen: ["lauterbrunnental"], hoehe: 1907, url: "https://storage.roundshot.com/5639f2dbddec02.49212452/allmendhubel-1920x1080.jpg", seite: S + "webcam-allmendhubel-muerren", quelle: "Roundshot" },
  { id: "birg", name: "Birg (Schilthornbahn)", regionen: ["lauterbrunnental"], hoehe: 2670, url: "https://storage.roundshot.com/5639f2324797c3.98380703/birg-1920x1080.jpg", seite: S + "webcam-birg-schilthornbahnen", quelle: "Roundshot" },
  { id: "maennlichen", name: "Männlichen", regionen: ["lauterbrunnental", "grindelwald"], hoehe: 2222, url: "https://www.swisspanorama.com/assets/images/maennlichen.jpg", seite: S + "webcam-maennlichen", quelle: "swisspanorama.com" },
  { id: "pfingstegg", name: "Pfingstegg (Grindelwald)", regionen: ["grindelwald"], hoehe: 1391, url: "https://storage2.roundshot.com/56161a61de32c8.72340813/pfingstegg-1920x1080.jpg", seite: S + "webcam-pfingstegg", quelle: "Roundshot" },
  { id: "bussalp", name: "Bussalp (Grindelwald)", regionen: ["grindelwald"], hoehe: 1800, url: "https://storage2.roundshot.com/53a0446509fab0.00534517/bussalp-1920x1080.jpg", seite: S + "webcam-bussalp-grindelwald", quelle: "Roundshot" },
  { id: "eiger-express", name: "Eiger Express (Grindelwald)", regionen: ["grindelwald"], hoehe: 950, url: "https://storage2.roundshot.com/5df0edf6b4e0b3.73492331/eiger-express-1920x1080.jpg", seite: S + "webcam-eiger-express", quelle: "Roundshot" },
  { id: "eigergletscher", name: "Eigergletscher", regionen: ["grindelwald"], hoehe: 2320, url: "https://storage2.roundshot.com/5aec2275b5dad4.34391000/eigergletscher-1920x1080.jpg", seite: S + "webcam-eigergletscher", quelle: "Roundshot" },
  { id: "niederhorn", name: "Niederhorn (Beatenberg)", regionen: ["thun", "interlaken"], hoehe: 1950, url: "https://storage2.roundshot.com/5a902bcdd01f11.04145516/niederhorn-1920x1080.jpg", seite: S + "webcam-niederhorn-beatenberg", quelle: "Roundshot" },
  { id: "heiligenschwendi", name: "Heiligenschwendi (Reha Zentrum)", regionen: ["thun"], hoehe: 1125, url: "https://rehabern.roundshot.com/structure.json", struktur: "https://rehabern.roundshot.com/structure.json", seite: "https://rehabern.roundshot.com/", quelle: "Roundshot" },
  { id: "axalp", name: "Axalp (Windegg)", regionen: ["interlaken"], hoehe: 1500, url: "https://storage.roundshot.com/5f8ed3efe2a147.60061295/axalp-windegg-1920x1080.jpg", seite: S + "webcam-axalp-windegg", quelle: "Roundshot" },
  { id: "faulensee", name: "Faulensee", regionen: ["thun"], hoehe: 560, url: "https://www.prowebcam.ch/webcam/faulensee/current/1200.jpg", seite: S + "webcam-faulensee", quelle: "prowebcam.ch" },
  { id: "sigriswil", name: "Schwanden ob Sigriswil", regionen: ["thun"], hoehe: 1050, url: "https://www.sternwarte-planetarium.ch/webcam/current.jpg", seite: S + "webcam-schwanden-ob-sigriswil", quelle: "sternwarte-planetarium.ch" },
];
