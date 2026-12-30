import { ladeVedurWolken } from "../../../lib/island/daten";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Bewölkung aus den Stationsprognosen der Veðurstofa Íslands.
export async function GET() {
  try {
    return Response.json(await ladeVedurWolken(), { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=10800" } });
  } catch (err) {
    console.error("Island/Wolken:", err instanceof Error ? err.message : err);
    return Response.json({ fehler: err instanceof Error ? err.message : "Fehler" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
