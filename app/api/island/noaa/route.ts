import { ladeOvation, ladeSonnenwind } from "../../../lib/island/daten";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Aurora-Karte und Sonnenwind von NOAA. null = Quelle nicht erreichbar oder unlesbar.
export async function GET() {
  const [o, w] = await Promise.allSettled([ladeOvation(), ladeSonnenwind()]);
  const ovation = o.status === "fulfilled" ? o.value : null;
  const wind = w.status === "fulfilled" ? w.value : null;
  const cache = ovation && wind ? "public, s-maxage=300, stale-while-revalidate=600" : "no-store";
  return Response.json({ ovation, wind }, { headers: { "Cache-Control": cache } });
}
