// Strassenzustand (Vegagerðin, offene Daten, CC BY 4.0): Zustand je Abschnitt (faerd2017_1) auf die Linien (faerdferlar2017_1) legen.
export type Punkt = [number, number]; // [Länge, Breite]
export type Abschnitt = { id: number; linie: Punkt[] };
export type Zustand = { id: number; code: string; name: string };
export type Strasse = { name: string; code: string; stufe: Stufe; linie: Punkt[] };
// Zustände wie in der Legende von umferdin.is (höher = wird weiter oben gezeichnet)
export type Stufe = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

const STUFEN: Record<string, Stufe> = {
  GREIDFAERT: 1, HALKUBLETTIR: 2, HALKA: 3, FLUGHALT: 4, KRAP: 5, SNJOTHEKJA: 6,
  THAEFINGUR: 7, THUNGFAERT: 8, LOKAD: 9, OFAERT_VEDUR: 9, OFAERT_ANNAD: 9,
};
/** 0 = ohne Winterdienst oder unbekannt */
export const stufeVon = (code: string): Stufe => STUFEN[code] ?? 0;

const inIsland = (x: number, y: number) => x > -26 && x < -12 && y > 62.5 && y < 67.5;

// Vereinfachen (Douglas-Peucker), damit die Antwort klein bleibt
export function vereinfache(p: Punkt[], toleranz = 0.0015): Punkt[] {
  if (p.length <= 2) return p;
  const [ax, ay] = p[0], [bx, by] = p[p.length - 1];
  const k = Math.cos((ay * Math.PI) / 180); // Längengrade sind hier schmaler
  const dx = (bx - ax) * k, dy = by - ay, laenge = Math.hypot(dx, dy);
  let weit = 0, bei = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const px = (p[i][0] - ax) * k, py = p[i][1] - ay;
    const d = laenge ? Math.abs(px * dy - py * dx) / laenge : Math.hypot(px, py);
    if (d > weit) { weit = d; bei = i; }
  }
  if (weit <= toleranz) return [p[0], p[p.length - 1]];
  return [...vereinfache(p.slice(0, bei + 1), toleranz).slice(0, -1), ...vereinfache(p.slice(bei), toleranz)];
}

type Feature = { properties?: Record<string, unknown>; geometry?: { type?: string; coordinates?: unknown } | null };

/** GeoJSON der Vegagerðin → Linien je Abschnitt. Jede Strecke kommt mehrfach in verschiedener Genauigkeit vor: die genaueste zählt. */
export function parseNetz(roh: unknown): Abschnitt[] {
  const features = (roh as { features?: Feature[] })?.features;
  if (!Array.isArray(features)) throw new Error("Strassennetz: unerwartete Antwort");
  const beste = new Map<string, Abschnitt>();
  for (const f of features) {
    const eig = Object.entries(f.properties ?? {}).find(([k]) => k.toLowerCase() === "idbutur");
    const id = Number(eig?.[1]);
    const g = f.geometry;
    if (!Number.isFinite(id) || !g) continue;
    const linien = (g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : []) as number[][][];
    for (const l of linien) {
      const punkte = l.map(([x, y]) => (inIsland(x, y) ? [x, y] : [y, x]) as Punkt).filter(([x, y]) => inIsland(x, y));
      if (punkte.length < 2) continue;
      const ende = (p: Punkt) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`;
      const schluessel = `${id}|${[ende(punkte[0]), ende(punkte[punkte.length - 1])].sort().join("|")}`;
      const alt = beste.get(schluessel);
      if (!alt || punkte.length > alt.linie.length) beste.set(schluessel, { id, linie: punkte });
    }
  }
  if (!beste.size) throw new Error("Strassennetz: keine Linien erkannt");
  const r = (x: number) => Math.round(x * 10000) / 10000;
  return [...beste.values()].map((a) => ({ id: a.id, linie: vereinfache(a.linie).map(([x, y]) => [r(x), r(y)] as Punkt) }));
}

export function parseZustand(roh: unknown): Zustand[] {
  if (!Array.isArray(roh) || !roh.length) throw new Error("Strassenzustand: unerwartete Antwort");
  return (roh as Record<string, unknown>[]).map((x) => ({ id: Number(x.IdButur), code: String(x.AstandYfirbord ?? ""), name: String(x.FulltNafnButs ?? x.StuttNafnButs ?? "") }));
}

export function verbinde(netz: Abschnitt[], zustand: Zustand[]): Strasse[] {
  const nach = new Map(zustand.map((z) => [z.id, z]));
  const strassen = netz.flatMap((a) => {
    const z = nach.get(a.id);
    return z ? [{ name: z.name, code: z.code, stufe: stufeVon(z.code), linie: a.linie }] : [];
  });
  if (!strassen.length) throw new Error("Strassen: Zustand und Linien passen nicht zusammen");
  return strassen;
}
