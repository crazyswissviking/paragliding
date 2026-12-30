import { ladeKp, ladeVedurWolken, ladeWolken } from "../../../lib/island/daten";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Kp-Vorhersage und Bewölkung. null = Quelle nicht erreichbar.
export async function GET() {
  const [k, w] = await Promise.allSettled([ladeKp(), 
    // Wolken von vedur.is; ohne Station in der Nähe oder bei Ausfall gilt Open-Meteo bzw. «bedeckt»
    ladeVedurWolken().then((v) => ({ ...v, werte: v.werte.map((z) => z.map((n) => (n < 0 ? 100 : n))) })).catch(() => ladeWolken())]);
  const kp = k.status === "fulfilled" ? k.value : null;
  const wolken = w.status === "fulfilled" ? w.value : null;
  const cache = kp && wolken ? "public, s-maxage=1800, stale-while-revalidate=3600" : "no-store";
  return Response.json({ kp, wolken }, { headers: { "Cache-Control": cache } });
}
