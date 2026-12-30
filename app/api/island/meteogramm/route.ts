import type { NextRequest } from "next/server";
import { ladeSchichten, ladeVedurPrognosen } from "../../../lib/island/daten";
import { ORTE } from "../../../lib/island/orte";
import { naechsteReihe } from "../../../lib/island/vedur";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Meteogramm eines festen Orts: die nächstgelegene vedur.is-Station mit Prognose.
export async function GET(request: NextRequest) {
  const ort = ORTE.find((o) => o.id === request.nextUrl.searchParams.get("ort"));
  if (!ort) return Response.json({ fehler: "Unbekannter Ort" }, { status: 400 });
  try {
    const [reihen, schichten] = await Promise.all([ladeVedurPrognosen(), ladeSchichten().catch(() => null)]);
    const nah = naechsteReihe(reihen, ort.lat, ort.lng);
    if (!nah) throw new Error("keine Station");
    return Response.json({ ...nah.reihe, km: Math.round(nah.km), schichten: schichten?.[ort.id] ?? null }, { headers: { "Cache-Control": schichten ? "public, s-maxage=1800, stale-while-revalidate=10800" : "no-store" } });
  } catch (err) {
    console.error("Island/Meteogramm:", err instanceof Error ? err.message : err);
    return Response.json({ fehler: err instanceof Error ? err.message : "Fehler" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
