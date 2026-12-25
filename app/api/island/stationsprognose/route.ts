import { NextResponse } from "next/server";
import { ladeStationsprognose } from "../../../lib/island/daten";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Windprognose je Station; Open-Meteo erlaubt gratis nur 10'000 Abrufe pro Tag, daher 3 Stunden zwischenspeichern.
export async function GET() {
  try {
    return NextResponse.json(await ladeStationsprognose(), { headers: { "Cache-Control": "public, s-maxage=10800, stale-while-revalidate=21600" } });
  } catch (err) {
    console.error("Island/stationsprognose:", err);
    return NextResponse.json({ error: "Daten nicht verfuegbar", grund: err instanceof Error ? err.message.slice(0, 200) : String(err) }, { status: 502 });
  }
}
