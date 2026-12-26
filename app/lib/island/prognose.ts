// Windprognose an den Stationen: Hilfsfunktionen für die Karte (rein, ohne Browser-Abhängigkeiten)
import type { Station, StationsPrognose } from "./daten";
import { indexBei, richtungBei, wertBei } from "./zeit";

export type StationAnzeige = Station & {
  prognose?: boolean; // Werte stammen aus der Prognose
  mess?: { wind: number; boe: number | null; richtung: number | null }; // gemessene Werte zum Vergleich
};

export type Verlauf = { zeiten: string[]; f: (number | null)[]; g: (number | null)[]; d: (number | null)[] };

/** Index der Station in der Prognose, oder -1 */
export function indexMap(p: StationsPrognose | null): Map<number, number> {
  return new Map((p?.ids ?? []).map((id, i) => [id, i]));
}

/**
 * Setzt bei jeder Station mit Prognose die Werte der gewählten Stunde ein; Stationen ohne Prognose
 * (oder ohne Wert in dieser Stunde) bleiben bei der Messung und bekommen richtung = null (werden blass gezeichnet).
 */
export function mitPrognose(st: Station[], p: StationsPrognose | null, idx: Map<number, number>, zeit: string): StationAnzeige[] {
  const t = p ? indexBei(p.zeiten, zeit) : -1; // auch zwischen zwei Stunden
  if (!p || t < 0) return st;
  return st.map((s) => {
    const i = idx.get(s.id);
    const f = i == null || !p.f[i] ? null : wertBei(p.f[i], t);
    if (i == null || typeof f !== "number") return { ...s, richtung: null };
    const d = p.d[i] ? richtungBei(p.d[i], t) : null;
    const g = p.g[i] ? wertBei(p.g[i], t) : null;
    return {
      ...s,
      wind: f,
      boe: typeof g === "number" ? g : null,
      richtung: typeof d === "number" ? d : null,
      prognose: true,
      mess: { wind: s.wind, boe: s.boe, richtung: s.richtung },
    };
  });
}

export function verlauf(p: StationsPrognose | null, idx: Map<number, number>, id: number): Verlauf | null {
  const i = idx.get(id);
  if (!p || i == null) return null;
  return { zeiten: p.zeiten, f: p.f[i], g: p.g[i], d: p.d[i] };
}
