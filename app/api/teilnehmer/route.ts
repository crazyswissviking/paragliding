import { NextResponse } from "next/server";
import { KEIN_KEY, serverClient } from "../../lib/supabase-server";

export const dynamic = "force-dynamic";

// Öffentliche Teilnehmerliste: nur Name und Termin, nie die Mailadresse.
export async function GET() {
  const db = serverClient();
  if (!db) return NextResponse.json(KEIN_KEY, { status: 503 });
  const { data, error } = await db.from("anmeldungen").select("name, termin").order("erstellt_am", { ascending: true });
  if (error) return NextResponse.json({ ok: false, text: "Teilnehmer konnten nicht geladen werden." }, { status: 500 });
  return NextResponse.json({ ok: true, teilnehmer: (data ?? []).map((a) => ({ name: a.name, termin: a.termin })) }, { headers: { "Cache-Control": "no-store" } });
}
