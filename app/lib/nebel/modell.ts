// Modellprognose (Open-Meteo, stündlich) für die Nebelregionen: Spread T−Td, Wind, Sicht, tiefe Wolken, Feuchte auf 925/850 hPa.
// Quelle: Open-Meteo (https://open-meteo.com)
import { holeJson, standardHoler, type Holer } from "../messnetz/holen";
import { REGIONEN } from "./regionen";
import type { RegionId } from "./typen";

export type ModellStunde = {
  zeit: string; // Ortszeit "YYYY-MM-DDTHH:MM"
  t: number | null;
  td: number | null;
  rh: number | null;
  wind: number | null; // km/h
  tief: number | null; // Bedeckung tiefe Wolken, %
  sicht: number | null; // m
  rh925: number | null;
  h925: number | null;
  rh850: number | null;
  h850: number | null;
  dir10: number | null; // Windrichtung 10 m, Grad
  stufen: ModellDruckstufe[]; // Druckflächen für den Querschnitt
};

export type ModellDruckstufe = { p: number; h: number | null; t: number | null; rh: number | null; kmh: number | null; dir: number | null };

export const DRUCKSTUFEN = [1000, 975, 950, 925, 900, 850, 800, 700];

export type ModellDaten = Record<RegionId, ModellStunde[]>;

const FELDER = [
  "temperature_2m",
  "dew_point_2m",
  "relative_humidity_2m",
  "wind_speed_10m",
  "cloud_cover_low",
  "visibility",
  "relative_humidity_925hPa",
  "geopotential_height_925hPa",
  "relative_humidity_850hPa",
  "geopotential_height_850hPa",
  "wind_direction_10m",
  ...DRUCKSTUFEN.flatMap((p) => [`temperature_${p}hPa`, `relative_humidity_${p}hPa`, `wind_speed_${p}hPa`, `wind_direction_${p}hPa`, `geopotential_height_${p}hPa`]),
];

type OmEintrag = { hourly?: Record<string, (number | string | null)[]> };

export function modellUrl(): string {
  const lat = REGIONEN.map((r) => r.lat).join(",");
  const lng = REGIONEN.map((r) => r.lng).join(",");
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&hourly=${FELDER.join(",")}&timezone=Europe%2FZurich&forecast_days=3&past_days=1`;
}

const zahl = (v: number | string | null | undefined): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function parseModell(roh: unknown): ModellDaten {
  const liste: OmEintrag[] = Array.isArray(roh) ? (roh as OmEintrag[]) : [roh as OmEintrag];
  if (liste.length !== REGIONEN.length) throw new Error("Open-Meteo: unerwartete Anzahl Orte");
  const out = {} as ModellDaten;
  REGIONEN.forEach((r, i) => {
    const h = liste[i]?.hourly;
    const zeiten = h?.time;
    if (!h || !Array.isArray(zeiten)) throw new Error("Open-Meteo: keine Stundenwerte");
    const feld = (k: string, j: number) => zahl(h[k]?.[j]);
    out[r.id] = zeiten.map((z, j) => ({
      zeit: String(z),
      t: feld("temperature_2m", j),
      td: feld("dew_point_2m", j),
      rh: feld("relative_humidity_2m", j),
      wind: feld("wind_speed_10m", j),
      tief: feld("cloud_cover_low", j),
      sicht: feld("visibility", j),
      rh925: feld("relative_humidity_925hPa", j),
      h925: feld("geopotential_height_925hPa", j),
      rh850: feld("relative_humidity_850hPa", j),
      h850: feld("geopotential_height_850hPa", j),
      dir10: feld("wind_direction_10m", j),
      stufen: DRUCKSTUFEN.map((p) => ({
        p,
        h: feld(`geopotential_height_${p}hPa`, j),
        t: feld(`temperature_${p}hPa`, j),
        rh: feld(`relative_humidity_${p}hPa`, j),
        kmh: feld(`wind_speed_${p}hPa`, j),
        dir: feld(`wind_direction_${p}hPa`, j),
      })),
    }));
  });
  return out;
}

export async function ladeModell(holer: Holer = standardHoler): Promise<ModellDaten> {
  return parseModell(await holeJson<unknown>(holer, modellUrl()));
}
