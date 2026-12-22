import { NextResponse } from "next/server";
import { ladeWebcams } from "../../../lib/island/daten";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  try {
    return NextResponse.json(await ladeWebcams(), { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=14400" } });
  } catch (err) {
    console.error("Island/webcams:", err);
    return NextResponse.json({ error: "Daten nicht verfuegbar", grund: err instanceof Error ? err.message.slice(0, 200) : String(err) }, { status: 502 });
  }
}
