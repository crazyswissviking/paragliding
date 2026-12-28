import { ladeKp, ladeWolken } from "../../../lib/island/daten";

export const dynamic = "force-dynamic";

// Kp-Vorhersage und Bewölkung. null = Quelle nicht erreichbar.
export async function GET() {
  const [k, w] = await Promise.allSettled([ladeKp(), ladeWolken()]);
  const kp = k.status === "fulfilled" ? k.value : null;
  const wolken = w.status === "fulfilled" ? w.value : null;
  const cache = kp && wolken ? "public, s-maxage=1800, stale-while-revalidate=3600" : "no-store";
  return Response.json({ kp, wolken }, { headers: { "Cache-Control": cache } });
}
