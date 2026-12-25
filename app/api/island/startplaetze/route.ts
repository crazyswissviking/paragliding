import { supabase } from "../../../supabase";
import { STARTPLAETZE, STARTPLATZ_FELDER } from "../../../lib/island/startplaetze";

export const dynamic = "force-dynamic";

// Eingeschaltete Startplätze aus Supabase. Fehlt die Tabelle oder ist die Datenbank nicht erreichbar, kommt die feste Liste.
export async function GET() {
  try {
    const { data, error } = await supabase.from("island_startplaetze").select(STARTPLATZ_FELDER).eq("aktiv", true).order("name").order("id");
    if (error) throw new Error(error.message);
    return Response.json(data ?? [], { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
  } catch (e) {
    console.error("Island-Startplätze:", e instanceof Error ? e.message : e);
    return Response.json(STARTPLAETZE, { headers: { "Cache-Control": "no-store" } });
  }
}
