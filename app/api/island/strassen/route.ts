import { ladeStrassen } from "../../../lib/island/daten";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // das Strassennetz ist beim ersten Mal gross

export async function GET() {
  try {
    return Response.json({ strassen: await ladeStrassen() }, { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=86400" } });
  } catch (e) {
    return Response.json({ fehler: e instanceof Error ? e.message : "Fehler" }, { status: 502 });
  }
}
