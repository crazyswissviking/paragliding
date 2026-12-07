import { NextResponse } from "next/server";
import { ladeNebelZwischengespeichert } from "../../lib/nebel";

// Nebel-Vorschau: Webcam-Auswertung (nur Kennzahlen, keine Bilder gespeichert), Messstationen, MeteoSchweiz, Modell.
// Serverseitig berechnet und 10 Minuten zwischengespeichert.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    const daten = await ladeNebelZwischengespeichert();
    return NextResponse.json(daten, { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1800" } });
  } catch (err) {
    console.error("Nebel-Fehler:", err);
    return NextResponse.json({ error: "Nebel-Vorschau nicht verfuegbar" }, { status: 502 });
  }
}
