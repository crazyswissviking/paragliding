import { ladeSafetravel, ladeStrassensperren } from "../../../lib/island/daten";

export const dynamic = "force-dynamic";

// Anzahl Meldungen von SafeTravel und gesperrter Strassen (Vegagerðin). null = Quelle nicht erreichbar.
export async function GET() {
  const [s, v] = await Promise.allSettled([ladeSafetravel(), ladeStrassensperren()]);
  const safetravel = s.status === "fulfilled" ? s.value : null;
  const strassen = v.status === "fulfilled" ? v.value : null;
  const cache = safetravel === null || strassen === null ? "no-store" : "public, s-maxage=600, stale-while-revalidate=1800";
  return Response.json({ safetravel, strassen }, { headers: { "Cache-Control": cache } });
}
