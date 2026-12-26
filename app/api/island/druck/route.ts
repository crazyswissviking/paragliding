import { NextResponse } from "next/server";
import { ladeDruck } from "../../../lib/island/daten";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  try {
    return NextResponse.json(await ladeDruck(), { headers: { "Cache-Control": "public, s-maxage=10800, stale-while-revalidate=21600" } });
  } catch (err) {
    console.error("Island/druck:", err);
    return NextResponse.json({ error: "Daten nicht verfuegbar", grund: err instanceof Error ? err.message.slice(0, 200) : String(err) }, { status: 502 });
  }
}
