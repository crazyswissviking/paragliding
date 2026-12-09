// Inhalte der Island-Seite. Die Texte unten kannst du frei anpassen; die Angebote kommen aus Supabase (Admin → Island).
import { supabase } from "../../supabase";

export type Angebot = { id: number; titel: string; beschreibung: string | null; kategorie: string | null; dauer: string | null; preis: string | null; bild_url: string | null };

export const ISLAND_TEXTE = {
  lead: "Hiken und Fliegen im Land von Feuer und Eis – geplant von Piloten, die wissen, wie schnell sich der Wind dort dreht.",
  hike: {
    titel: "Zu Fuss durch Lavafelder und Gletschertäler",
    text: "Island ist ein Wanderland: farbige Rhyolithberge, heisse Quellen, Wasserfälle und endlose Weite. Wir suchen Routen aus, die zum Wetter und zur Gruppe passen – vom Tagesausflug bis zur Mehrtagestour.",
    punkte: ["Tagestouren und Mehrtagestrekking", "Routenwahl nach Wind und Sicht", "Kleine Gruppen"],
  },
  fly: {
    titel: "Gleitschirmfliegen über Vulkanen und Küsten",
    text: "Isländische Küsten, Hänge und Fjorde bieten eindrückliche Flüge – bei oft kräftigem Wind. Geflogen wird nur, wenn Wind, Böen und Gelände zusammenpassen. Eigene Ausrüstung, gültige Lizenz und Versicherung sind Voraussetzung.",
    punkte: ["Flüge nur bei passenden Bedingungen", "Briefing zu Gelände und Wind vor Ort", "Hike & Fly möglich"],
  },
  meteo: {
    titel: "Meteo – die Flugwind-Karte für Island",
    text: "Animierte Windprognose für die nächsten 48 Stunden, aktuelle Messwerte der Strassenwetterstationen und Live-Webcams entlang der Strassen. Das Wetter in Island ändert sich schnell – immer mehrere Quellen vergleichen.",
  },
  angebote: { titel: "Angebote", text: "Unsere Touren und Pakete. Gefällt dir etwas oder möchtest du eine eigene Tour? Schick uns eine unverbindliche Anfrage." },
};

export const QUELLEN = [
  { name: "vedur.is", href: "https://vedur.is", text: "Isländischer Wetterdienst: Prognosen, Warnungen, Messwerte" },
  { name: "umferdin.is", href: "https://umferdin.is", text: "Strassenzustand, Sperrungen und Webcams" },
  { name: "safetravel.is", href: "https://safetravel.is", text: "Sicherheitsinfos und Reisemeldung für Island" },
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
