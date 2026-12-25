import { ladeErdbeben } from "../../../lib/island/daten";

export const dynamic = "force-dynamic";

// Erdbeben der letzten 48 Stunden (ab M 3), Quakes-API der Veðurstofa Íslands, 5 Minuten zwischengespeichert.
export async function GET() {
  try {
    return Response.json(await ladeErdbeben(), { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900" } });
  } catch (e) {
    return Response.json({ fehler: e instanceof Error ? e.message : "Fehler" }, { status: 502 });
  }
}
