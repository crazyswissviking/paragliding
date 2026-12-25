import { ladeOrte } from "../../../lib/island/daten";

export const dynamic = "force-dynamic";

// Wettersymbole: Stundenprognose an den Orten aus app/lib/island/orte.ts. Open-Meteo, 3 Stunden zwischengespeichert.
export async function GET() {
  try {
    return Response.json(await ladeOrte(), { headers: { "Cache-Control": "public, s-maxage=10800, stale-while-revalidate=21600" } });
  } catch (e) {
    return Response.json({ fehler: e instanceof Error ? e.message : "Fehler" }, { status: 502 });
  }
}
