import { NextResponse } from "next/server";
import { KEIN_KEY, UUID, serverClient } from "../../lib/supabase-server";

export const dynamic = "force-dynamic";

// Abmeldung nur mit dem zufälligen Code aus der Bestätigungsmail (nicht mit der fortlaufenden ID).
export async function GET(request: Request) {
  const db = serverClient();
  if (!db) return NextResponse.json(KEIN_KEY, { status: 503 });
  const code = new URL(request.url).searchParams.get("code") ?? "";
  if (!UUID.test(code)) return NextResponse.json({ ok: false }, { status: 404 });
  const { data } = await db.from("anmeldungen").select("name, termin").eq("abmelde_code", code).maybeSingle();
  if (!data) return NextResponse.json({ ok: false }, { status: 404 });
  return NextResponse.json({ ok: true, name: data.name, termin: data.termin }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const db = serverClient();
  if (!db) return NextResponse.json(KEIN_KEY, { status: 503 });
  let code = "";
  try {
    const body = await request.json();
    code = typeof body?.code === "string" ? body.code : "";
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (!UUID.test(code)) return NextResponse.json({ ok: false }, { status: 404 });
  const { data, error } = await db.from("anmeldungen").delete().eq("abmelde_code", code).select("id");
  if (error || !data?.length) return NextResponse.json({ ok: false }, { status: error ? 500 : 404 });
  return NextResponse.json({ ok: true });
}
