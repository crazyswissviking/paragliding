import { NextResponse } from "next/server";
import { ladeStationen } from "../../../lib/island/daten";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  try {
    return NextResponse.json(await ladeStationen(), { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=1200" } });
  } catch (err) {
    console.error("Island/stationen:", err);
    return NextResponse.json({ error: "Daten nicht verfuegbar", grund: err instanceof Error ? err.message.slice(0, 200) : String(err) }, { status: 502 });
  }
}
