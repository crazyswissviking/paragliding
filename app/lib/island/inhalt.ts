// Inhalte der Island-Seite. Die festen Texte stehen in app/lib/i18n/texte.ts; die Angebote kommen aus Supabase (Admin → Island).
import { supabase } from "../../supabase";

export type Angebot = { id: number; titel: string; beschreibung: string | null; kategorie: string | null; dauer: string | null; preis: string | null; bild_url: string | null };

export const QUELLEN: { name: string; href: string; text: "island.quelle.vedur" | "island.quelle.umferdin" | "island.quelle.safetravel" | "island.quelle.pixweather" }[] = [
  { name: "vedur.is", href: "https://vedur.is", text: "island.quelle.vedur" },
  { name: "umferdin.is", href: "https://umferdin.is", text: "island.quelle.umferdin" },
  { name: "PIXWeather", href: "https://stations.pixweather.io", text: "island.quelle.pixweather" },
  { name: "safetravel.is", href: "https://safetravel.is", text: "island.quelle.safetravel" },
];

export async function ladeAngebote(): Promise<Angebot[]> {
  try {
    const { data, error } = await supabase.from("island_angebote").select("id,titel,beschreibung,kategorie,dauer,preis,bild_url").eq("aktiv", true).order("reihenfolge", { ascending: true }).order("id", { ascending: true });
    if (error) throw error;
    return (data as Angebot[]) ?? [];
  } catch (e) {
    console.error("Island-Angebote:", e instanceof Error ? e.message : e);
    return [];
  }
}
