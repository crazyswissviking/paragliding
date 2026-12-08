// Bildanalyse für Webcam-Standbilder: aus einem Foto werden wenige Kennzahlen gewonnen
// (Helligkeit, Farbigkeit, Kanten, Gleichförmigkeit je Bilddrittel) und daraus eine grobe Sichtklasse abgeleitet.
// Es werden keine Bilder gespeichert oder weitergegeben – nur diese Zahlen.

export const RB = 96; // Breite des verkleinerten Rasters
export const RH = 54; // Höhe

export type Raster = { b: number; h: number; rgb: Float32Array }; // je Pixel 3 Werte (R, G, B), 0–255

// Verkleinert ein Bild (RGBA oder RGB, zeilenweise) durch Mittelwertbildung auf RB × RH
export function rasterAus(daten: ArrayLike<number>, breite: number, hoehe: number, kanaele: 3 | 4 = 4): Raster {
  const rgb = new Float32Array(RB * RH * 3);
  const zaehler = new Float32Array(RB * RH);
  for (let y = 0; y < hoehe; y++) {
    const ry = Math.min(RH - 1, Math.floor((y * RH) / hoehe));
    for (let x = 0; x < breite; x++) {
      const rx = Math.min(RB - 1, Math.floor((x * RB) / breite));
      const i = (y * breite + x) * kanaele;
      const j = ry * RB + rx;
      rgb[j * 3] += daten[i];
      rgb[j * 3 + 1] += daten[i + 1];
      rgb[j * 3 + 2] += daten[i + 2];
      zaehler[j] += 1;
    }
  }
  for (let j = 0; j < RB * RH; j++) {
    const n = zaehler[j] || 1;
    rgb[j * 3] /= n;
    rgb[j * 3 + 1] /= n;
    rgb[j * 3 + 2] /= n;
  }
  return { b: RB, h: RH, rgb };
}

export type Band = {
  l: number; // mittlere Helligkeit 0–255
  s: number; // mittlere Farbsättigung 0–1
  kante: number; // Anteil Pixel mit deutlichem Kontrast zum Nachbarn (Struktur)
  gleich: number; // Anteil gleichförmiger Pixel (nahe am Median, ohne Kanten) – typisch für Nebel/Wolken
  blau: number; // Anteil «Himmelblau»
  glattHell: number; // Anteil heller, farbloser, glatter Pixel (Nebel-/Wolkenfläche, aber auch Schnee)
  glattGrau: number; // Anteil farbloser, glatter Pixel mittlerer Helligkeit oder heller (geschlossene Wolkendecke)
};
export type Merkmale = { gesamt: Band; oben: Band; mitte: Band; unten: Band };

function band(lum: Float32Array, sat: Float32Array, blau: Uint8Array, kante: Uint8Array, glatt: Uint8Array, b: number, y0: number, y1: number): Band {
  const werte: number[] = [];
  let sl = 0;
  let ss = 0;
  let sk = 0;
  let sb = 0;
  let gh = 0;
  let gg = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < b; x++) {
      const j = y * b + x;
      werte.push(lum[j]);
      sl += lum[j];
      ss += sat[j];
      sk += kante[j];
      sb += blau[j];
      if (glatt[j] && sat[j] < 0.12) {
        if (lum[j] > 165) gh++;
        if (lum[j] > 110) gg++;
      }
      n++;
    }
  }
  if (!n) return { l: 0, s: 0, kante: 0, gleich: 0, blau: 0, glattHell: 0, glattGrau: 0 };
  werte.sort((p, q) => p - q);
  const median = werte[Math.floor(n / 2)];
  let gl = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < b; x++) {
      const j = y * b + x;
      if (Math.abs(lum[j] - median) <= 12 && !kante[j]) gl++;
    }
  }
  return { l: sl / n, s: ss / n, kante: sk / n, gleich: gl / n, blau: sb / n, glattHell: gh / n, glattGrau: gg / n };
}

export function merkmale(r: Raster): Merkmale {
  const { b, h, rgb } = r;
  const lum = new Float32Array(b * h);
  const sat = new Float32Array(b * h);
  const blau = new Uint8Array(b * h);
  for (let j = 0; j < b * h; j++) {
    const R = rgb[j * 3];
    const G = rgb[j * 3 + 1];
    const B = rgb[j * 3 + 2];
    lum[j] = 0.299 * R + 0.587 * G + 0.114 * B;
    const mx = Math.max(R, G, B);
    const mn = Math.min(R, G, B);
    sat[j] = mx > 15 ? (mx - mn) / mx : 0;
    blau[j] = B > R + 12 && B >= G && sat[j] > 0.15 ? 1 : 0;
  }
  const kante = new Uint8Array(b * h);
  const glatt = new Uint8Array(b * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < b - 1; x++) {
      const j = y * b + x;
      const gx = Math.abs(lum[j + 1] - lum[j - 1]);
      const gy = Math.abs(lum[j + b] - lum[j - b]);
      const gm = Math.max(gx, gy);
      kante[j] = gm >= 10 ? 1 : 0;
      glatt[j] = gm < 5 ? 1 : 0;
    }
  }
  const d = Math.floor(h / 3);
  return {
    gesamt: band(lum, sat, blau, kante, glatt, b, 1, h - 1),
    oben: band(lum, sat, blau, kante, glatt, b, 1, d),
    mitte: band(lum, sat, blau, kante, glatt, b, d, 2 * d),
    unten: band(lum, sat, blau, kante, glatt, b, 2 * d, h - 1),
  };
}

export type Sichtklasse =
  | "klar" // gute Fernsicht, viel Struktur
  | "dunst" // Fernsicht eingeschränkt, aber Struktur erkennbar
  | "im_nebel" // Kamera steckt im Nebel bzw. in der Wolke
  | "nebelmeer" // unter der Kamera liegt eine geschlossene Nebel-/Wolkendecke
  | "decke" // über der Kamera liegt eine geschlossene Decke, darunter ist das Tal sichtbar
  | "dunkel"; // Nacht/Dämmerung: keine Aussage

// Himmel im oberen Bilddrittel: blau, teils bewölkt, bedeckt (graue/weisse Wolkendecke), in der Wolke (Kamera im Nebel), unklar, dunkel
export type Himmel = "blau" | "teils" | "bedeckt" | "wolke" | "unklar" | "dunkel";

export type Klassierung = { klasse: Sichtklasse; sicherheit: number; grund: string; himmel: Himmel };

export function himmelAus(m: Merkmale, klasse: Sichtklasse): Himmel {
  if (klasse === "dunkel") return "dunkel";
  if (klasse === "im_nebel") return "wolke";
  const o = m.oben;
  if (o.blau >= 0.5) return "blau";
  if (o.blau >= 0.2) return "teils";
  // Keine blauen Flächen: farblose, glatte Fläche = Wolken-/Nebeldecke; Dämmerungsfarben und Gebirge bleiben «unklar»
  if (o.glattGrau >= 0.35 || (o.gleich >= 0.5 && o.s < 0.15)) return "bedeckt";
  return "unklar";
}

function klassiereSicht(m: Merkmale): Omit<Klassierung, "himmel"> {
  const { gesamt: g, oben: o, mitte: mi, unten: u } = m;
  if (g.l < 55) return { klasse: "dunkel", sicherheit: 0.9, grund: "zu dunkel für eine Aussage" };
  // Alles farblos und glatt, kaum Struktur: Kamera steckt im Nebel bzw. in der Wolke
  if (g.glattGrau >= 0.75 && g.kante < 0.05 && g.s < 0.15) {
    return { klasse: "im_nebel", sicherheit: Math.min(1, 0.6 + (g.glattGrau - 0.75) * 1.5), grund: "Bild überall gleichförmig und ohne Kontrast" };
  }
  // Hellweisse, glatte Fläche in der unteren Bildhälfte, darüber Himmel oder Berge: Nebelmeer unter der Kamera.
  // (Schneeflächen sehen ähnlich aus – darum wird dieses Urteil in der Auswertung gegengeprüft.)
  const flaeche = Math.max(mi.glattHell, u.glattHell);
  if (flaeche >= 0.22 && (o.blau >= 0.15 || o.kante >= 0.1)) {
    return { klasse: "nebelmeer", sicherheit: Math.min(1, 0.45 + (flaeche - 0.22) * 2), grund: "grosse hellweisse, glatte Fläche unter dem Horizont" };
  }
  // Geschlossene graue Decke oben, kein blauer Himmel: Hochnebel/Wolkendecke über der Kamera
  if (o.glattHell >= 0.4 && o.blau < 0.1) {
    return { klasse: "decke", sicherheit: Math.min(1, 0.5 + (o.glattHell - 0.4) * 1.2), grund: "oben geschlossene graue Decke, kein blauer Himmel" };
  }
  if (g.kante < 0.1 && g.s < 0.2) return { klasse: "dunst", sicherheit: 0.5, grund: "wenig Kontrast, Fernsicht eingeschränkt" };
  return { klasse: "klar", sicherheit: Math.min(1, 0.5 + g.kante), grund: "viel Struktur und Farbe" };
}

export function klassiere(m: Merkmale): Klassierung {
  const k = klassiereSicht(m);
  return { ...k, himmel: himmelAus(m, k.klasse) };
}

export function analysiereRGBA(daten: ArrayLike<number>, breite: number, hoehe: number, kanaele: 3 | 4 = 4) {
  const m = merkmale(rasterAus(daten, breite, hoehe, kanaele));
  return { merkmale: m, ...klassiere(m) };
}
