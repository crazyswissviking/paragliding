"use client";
// Admin → Einstellungen: Schalter der Island-Wetterkarte.
import { useEffect, useState } from "react";
import { supabase } from "../../supabase";
import { ISLAND_KARTE_SCHLUESSEL, KARTEN_STANDARD, kartenEinstellungen, type KartenEinstellungen } from "../../lib/island/einstellungen";

const SCHALTER: [keyof KartenEinstellungen, string, string][] = [
  ["vollbild", "Beim Laden auf Vollbild schalten", "Gilt für vedur.vikingfly.ch, nicht für die Karte innerhalb der Island-Seite."],
  ["gpsFokus", "Beim Laden auf die GPS-Position zoomen", "Aus: die Karte zeigt ganz Island, der Standort erscheint nur als Punkt."],
  ["wetterkarten", "Knopf «Wetterkarten» anzeigen", ""],
  ["warnungen", "Warndreiecke anzeigen", "Warnungen von vedur.is, SafeTravel und umferdin.is (gesperrte Strassen)."],
];

export default function IslandKarteSchalter() {
  const [e, setE] = useState<KartenEinstellungen>(KARTEN_STANDARD);
  const [bereit, setBereit] = useState(false);
  const [speichert, setSpeichert] = useState(false);
  const [meldung, setMeldung] = useState<{ gut: boolean; text: string } | null>(null);

  useEffect(() => {
    supabase.from("einstellungen").select("wert").eq("schluessel", ISLAND_KARTE_SCHLUESSEL).limit(1).then(({ data, error }) => {
      if (error) { setMeldung({ gut: false, text: "Die Einstellungen konnten nicht geladen werden. Bitte die Seite neu laden." }); return; }
      setE(kartenEinstellungen(data?.[0]?.wert));
      setBereit(true);
    });
  }, []);

  async function umschalten(k: keyof KartenEinstellungen) {
    const neu = { ...e, [k]: !e[k] };
    setSpeichert(true);
    setMeldung(null);
    const wert = JSON.stringify(neu);
    let { data, error } = await supabase.from("einstellungen").update({ wert }).eq("schluessel", ISLAND_KARTE_SCHLUESSEL).select();
    // Beim ersten Mal gibt es die Zeile noch nicht
    if (!error && !data?.length) ({ data, error } = await supabase.from("einstellungen").insert({ schluessel: ISLAND_KARTE_SCHLUESSEL, wert }).select());
    setSpeichert(false);
    if (error || !data?.length) {
      setMeldung({ gut: false, text: `Nicht gespeichert${error ? ` (${error.message})` : ""}. Bitte neu anmelden und nochmals versuchen.` });
      return;
    }
    setE(neu);
    setMeldung({ gut: true, text: "Gespeichert – gilt ab dem nächsten Laden der Karte." });
  }

  return (
    <div style={{ border: "1px solid #ddd", borderRadius: "12px", padding: "24px", marginTop: 24 }}>
      <h3 style={{ margin: "0 0 12px", fontSize: "18px" }}>🗺️ Island-Wetterkarte</h3>
      {SCHALTER.map(([k, text, hinweis]) => (
        <label key={k} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 14, cursor: "pointer" }}>
          <input type="checkbox" role="switch" checked={e[k]} disabled={!bereit || speichert} onChange={() => void umschalten(k)} style={{ width: 20, height: 20, marginTop: 1, flex: "none" }} />
          <span>
            <span style={{ fontWeight: "bold", fontSize: 14 }}>{text}</span>
            {hinweis && <span style={{ display: "block", fontSize: 13, color: "#555" }}>{hinweis}</span>}
          </span>
        </label>
      ))}
      {meldung && <p role="status" style={{ color: meldung.gut ? "#2d6a4f" : "#b00020", fontWeight: "bold", margin: 0 }}>{meldung.text}</p>}
    </div>
  );
}
