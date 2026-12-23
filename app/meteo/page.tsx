import type { Metadata } from "next";
import FlugWetter from "../components/FlugWetter";
import { holeT } from "../lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await holeT();
  return { title: t("meteo.seitentitel"), description: t("meteo.beschreibung") };
}

// Das Flugwetter bleibt wie bisher (helles Design), nur nicht mehr auf der Startseite.
export default async function MeteoSeite() {
  const { t } = await holeT();
  return (
    <main style={{ background: "linear-gradient(180deg, #0d1b30 0, #0d1b30 140px, #dbeafb 140px, #f4f9ff 100%)", minHeight: "calc(100vh - 60px)" }}>
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "40px 16px 0" }}>
        <p style={{ margin: "0 0 6px", fontSize: 12, letterSpacing: 2, textTransform: "uppercase", color: "#e3a72f", fontWeight: 700 }}>{t("meteo.seitentitel")}</p>
        <h1 style={{ margin: 0, fontSize: "clamp(28px, 5vw, 42px)", fontWeight: 800, color: "#fff" }}>{t("home.meteo.titel")}</h1>
      </div>
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "46px 16px 56px", textAlign: "center", color: "#1f3a5a" }}>
        <FlugWetter />
      </div>
    </main>
  );
}
