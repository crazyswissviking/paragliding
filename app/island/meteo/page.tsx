import type { Metadata } from "next";
import MeteoBereich from "../../components/island/MeteoBereich";
import { holeT } from "../../lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await holeT();
  return { title: t("island.meteo.titel"), description: t("island.meteo.text") };
}

// Eigene Seite für das Island-Wetter (erreichbar auch über vedur.vikingfly.ch).
export default function IslandMeteoSeite() {
  return (
    <main style={{ minHeight: "calc(100vh - 60px)" }}>
      <MeteoBereich eigeneSeite />
    </main>
  );
}
