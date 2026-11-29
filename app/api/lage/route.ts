import { NextResponse } from "next/server";
import { ladeLageZwischengespeichert } from "../../lib/lage";

// Lagetext, Nordschweiz-Prognose, Frontenkarte und Payerne-Sondierung (Quelle: MeteoSchweiz) – serverseitig abgeholt und 10 Min. zwischengespeichert.
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  try {
    const daten = await ladeLageZwischengespeichert();
    if (!daten.lage && !daten.nord && !daten.sondierung && !daten.karte) {
      return NextResponse.json({ error: "MeteoSchweiz-Daten nicht verfuegbar", fehler: daten.fehler }, { status: 502 });
    }
    return NextResponse.json(daten, { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1800" } });
  } catch (err) {
    console.error("Lage-Fehler:", err);
    return NextResponse.json({ error: "Lage nicht verfuegbar" }, { status: 502 });
  }
}
