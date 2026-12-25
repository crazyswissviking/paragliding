import { ladeWarnungen } from "../../../lib/island/daten";

export const dynamic = "force-dynamic";

// Aktive Warnungen (CAP) der Veðurstofa Íslands, 10 Minuten zwischengespeichert.
export async function GET() {
  try {
    return Response.json(await ladeWarnungen(), { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1800" } });
  } catch (e) {
    return Response.json({ fehler: e instanceof Error ? e.message : "Fehler" }, { status: 502 });
  }
}
