import IslandKarteLaden from "./IslandKarteLaden";
import { QUELLEN } from "../../lib/island/inhalt";
import { holeT } from "../../lib/i18n/server";
import { ISLAND_KARTE_SCHLUESSEL, kartenEinstellungen } from "../../lib/island/einstellungen";
import { supabase } from "../../supabase";

// Flugwind-Karte und Messstationen für Island: auf /island (Abschnitt «meteo») und als eigene Seite /island/meteo (vedur.vikingfly.ch).
export default async function MeteoBereich({ eigeneSeite = false }: { eigeneSeite?: boolean }) {
  const { t } = await holeT();
  const { data } = await supabase.from("einstellungen").select("wert").eq("schluessel", ISLAND_KARTE_SCHLUESSEL).limit(1);
  const gespeichert = kartenEinstellungen(data?.[0]?.wert);
  // Innerhalb der Island-Seite würde das Vollbild die Angebote verdecken
  const einstellungen = { ...gespeichert, vollbild: eigeneSeite && gespeichert.vollbild };
  return (
      <section id="meteo" className="vf-band vf-band-dunkel" aria-labelledby="meteo-t" style={{ scrollMarginTop: 60 }}>
        <div className="vf-inner">
          <div className="vf-kopf">
            <div>
              <h2 className="vf-h2" id="meteo-t">{t("island.meteo.titel")}</h2>
            </div>
          </div>
          <IslandKarteLaden einstellungen={einstellungen} />
          <ul style={{ listStyle: "none", margin: "20px 0 0", padding: 0, display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
            {QUELLEN.map((q) => (
              <li key={q.href}>
                <a href={q.href} target="_blank" rel="noopener noreferrer" className="vf-karte" style={{ padding: "14px 16px", textDecoration: "none" }}>
                  <strong style={{ color: "#6cb8ff" }}>{q.name} ↗</strong>
                  <span className="vf-karte-meta">{t(q.text)}</span>
                </a>
              </li>
            ))}
          </ul>
          <p className="vf-karte-meta" style={{ marginTop: 14 }}>
            {t("island.hinweis")}
          </p>
        </div>
      </section>
  );
}
