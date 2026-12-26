// Isobaren (Linien gleichen Luftdrucks, alle 5 hPa wie beim Wetterdienst) aus dem groben Druckraster.
import { DRUCK_GITTER, type DruckRaster } from "./druck";
import { wertBei } from "./zeit";

const FEIN = 8; // Zwischenpunkte je Rasterschritt
export const ISOBAREN_ABSTAND = 5;

// Catmull-Rom: weich durch die Rasterwerte
const kurve = (a: number, b: number, c: number, d: number, f: number) => b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));

export type Isobare = { hpa: number; punkte: [number, number][] }; // [lng, lat]

export function isobaren(r: DruckRaster, t: number): Isobare[] {
  const { nx, ny, lat0, dlat, lng0, dlng } = DRUCK_GITTER;
  const roh = r.p.map((reihe) => wertBei(reihe, t));
  if (roh.some((v) => v == null)) return [];
  const g = (x: number, y: number) => roh[Math.max(0, Math.min(ny - 1, y)) * nx + Math.max(0, Math.min(nx - 1, x))] as number;
  const B = (nx - 1) * FEIN + 1, H = (ny - 1) * FEIN + 1;
  const f = new Float64Array(B * H);
  for (let j = 0; j < H; j++) {
    const y = Math.min(ny - 2, Math.floor(j / FEIN)), ay = j / FEIN - y;
    for (let i = 0; i < B; i++) {
      const x = Math.min(nx - 2, Math.floor(i / FEIN)), ax = i / FEIN - x;
      const zeile = (k: number) => kurve(g(x - 1, k), g(x, k), g(x + 1, k), g(x + 2, k), ax);
      f[j * B + i] = kurve(zeile(y - 1), zeile(y), zeile(y + 1), zeile(y + 2), ay);
    }
  }
  let min = Infinity, max = -Infinity;
  for (const v of f) { if (v < min) min = v; if (v > max) max = v; }
  const aus: Isobare[] = [];
  const A = ISOBAREN_ABSTAND;
  for (let hpa = Math.ceil(min / A) * A; hpa <= max; hpa += A) {
    // Marching Squares: jede Zelle liefert Strecken zwischen zwei Kanten; über die Kantennummer werden sie verkettet
    const punkte = new Map<number, [number, number]>();
    const nachbarn = new Map<number, number[]>();
    const kante = (i: number, j: number, senkrecht: boolean) => {
      const k = (j * B + i) * 2 + (senkrecht ? 1 : 0);
      if (!punkte.has(k)) {
        const a = f[j * B + i], b = senkrecht ? f[(j + 1) * B + i] : f[j * B + i + 1];
        const s = (hpa - a) / (b - a);
        punkte.set(k, [lng0 + ((i + (senkrecht ? 0 : s)) / FEIN) * dlng, lat0 + ((j + (senkrecht ? s : 0)) / FEIN) * dlat]);
      }
      return k;
    };
    const strecke = (a: number, b: number) => {
      for (const [p, q] of [[a, b], [b, a]]) { const n = nachbarn.get(p); if (n) n.push(q); else nachbarn.set(p, [q]); }
    };
    for (let j = 0; j < H - 1; j++) for (let i = 0; i < B - 1; i++) {
      const ul = f[j * B + i] >= hpa, ur = f[j * B + i + 1] >= hpa, ol = f[(j + 1) * B + i] >= hpa, or = f[(j + 1) * B + i + 1] >= hpa;
      const k: number[] = [];
      if (ul !== ur) k.push(kante(i, j, false));
      if (ur !== or) k.push(kante(i + 1, j, true));
      if (ol !== or) k.push(kante(i, j + 1, false));
      if (ul !== ol) k.push(kante(i, j, true));
      if (k.length === 2) strecke(k[0], k[1]);
      else if (k.length === 4) { strecke(k[0], k[1]); strecke(k[2], k[3]); }
    }
    const besucht = new Set<number>();
    const folge = (start: number) => {
      const linie = [punkte.get(start)!];
      besucht.add(start);
      let hier = start;
      for (;;) {
        const n: number | undefined = nachbarn.get(hier)!.find((x) => !besucht.has(x));
        if (n === undefined) break;
        besucht.add(n); linie.push(punkte.get(n)!); hier = n;
      }
      if (linie.length > 3 && nachbarn.get(hier)!.includes(start)) linie.push(punkte.get(start)!); // Ring schliessen
      if (linie.length > 2) aus.push({ hpa, punkte: linie });
    };
    for (const [k, n] of nachbarn) if (n.length === 1 && !besucht.has(k)) folge(k); // offene Linien vom Rand her
    for (const k of nachbarn.keys()) if (!besucht.has(k)) folge(k);
  }
  return aus;
}
