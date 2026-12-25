// Erdbeben aus der Quakes-API der Veðurstofa Íslands (GeoJSON). Feldnamen werden tolerant gelesen,
// weil die API noch jung ist.
export type Erdbeben = {
  id: string;
  zeit: string; // ISO (UTC)
  lat: number;
  lng: number;
  m: number; // Magnitude
  tiefe: number | null; // km
  ort: string;
  geprueft: boolean;
};

const zahl = (...werte: unknown[]): number | null => {
  for (const w of werte) {
    const n = typeof w === "string" ? Number(w) : w;
    if (typeof n === "number" && Number.isFinite(n)) return n;
  }
  return null;
};

export function parseErdbeben(roh: unknown, mindestM = 3): Erdbeben[] {
  const fs = (roh as { features?: unknown[] } | null)?.features;
  if (!Array.isArray(fs)) throw new Error("Quakes-API: keine Features");
  const out: Erdbeben[] = [];
  for (const f of fs as { geometry?: { coordinates?: number[] }; properties?: Record<string, unknown>; id?: unknown }[]) {
    const p = f.properties ?? {};
    const c = f.geometry?.coordinates;
    const m = zahl(p.magnitude, p.mag, p.size, p.ml, p.Mw, p.m);
    const zeit = String(p.time ?? p.time_utc ?? p.origin_time ?? p.t ?? "");
    const t = Date.parse(/(?:Z|[+-]\d\d:?\d\d)$/i.test(zeit) ? zeit : zeit.replace(" ", "T") + "Z"); // ohne Zonenangabe: UTC
    const lng = zahl(c?.[0], p.longitude, p.lon);
    const lat = zahl(c?.[1], p.latitude, p.lat);
    if (m == null || m < mindestM || lat == null || lng == null || !Number.isFinite(t)) continue;
    const art = String(p.type ?? "earthquake").toLowerCase();
    if (art && !art.includes("earthquake") && art !== "tectonic") continue; // Sprengungen, «nicht existent» usw. entfallen
    const tiefe = zahl(p.depth, p.depth_km, c?.[2]);
    out.push({
      id: String(p.event_id ?? p.id ?? f.id ?? `${zeit}_${lat}_${lng}`),
      zeit: new Date(t).toISOString(),
      lat, lng,
      m: Math.round(m * 10) / 10,
      tiefe: tiefe == null ? null : Math.round(Math.abs(tiefe) * 10) / 10,
      ort: String(p.region ?? p.location ?? p.place ?? ""),
      geprueft: /manual|review/i.test(String(p.evaluation_mode ?? p.status ?? "")),
    });
  }
  return out.sort((a, b) => b.zeit.localeCompare(a.zeit));
}
