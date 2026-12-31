"use client";
// Admin → Einstellungen: Schalter der Island-Wetterkarte.
import { useEffect, useState } from "react";
import { supabase } from "../../supabase";
import { ISLAND_KARTE_SCHLUESSEL, KARTEN_STANDARD, VORGABEN_STAND, kartenEinstellungen, type KartenEinstellungen } from "../../lib/island/einstellungen";

type Schluessel = keyof KartenEinstellungen;

// Je Zeile: Name, Schalter «Knopf anzeigen», Schalter «beim Laden eingeschaltet»
const KNOEPFE: [string, Schluessel | null, Schluessel | null][] = [
  ["▶ Abspielen", "kAbspielen", "abspielen"],
  ["🗺 Ganz Island", "kGanzIsland", null],
  ["📍 Standort", "kStandort", "standort"],
  ["🌬 Wind", "kWind", "wind"],
  ["🌧 Regen", "kRegen", "regen"],
  ["📍 Stationen", "kStationen", "stationen"],
  ["🪂 Startplätze", "kStartplaetze", "startplaetze"],
  ["☀️ Wettersymbole", "kWetter", "wetter"],
  ["🕒 Zeitleiste (Computer)", "kZeitleiste", "zeitleiste"],
  ["🕒 Zeitleiste (Handy)", null, "zeitleisteHandy"],
  ["📅 Wetterprognose", "kPrognose", "prognose"],
  ["ℹ️ Legende", "kLegende", "legende"],
  ["Einheit km/h – m/s (ein = m/s)", "kEinheit", "meterProSekunde"],
  ["⛶ Vollbild", "kVollbild", "vollbild"],
  ["🌦 Wetterkarten", "wetterkarten", null],
  ["☁️ Wolken (vedur.is)", "kWolken", "wolken"],
  ["⛰ 3D-Ansicht", "k3d", "ansicht3d"],
  ["📈 Meteogramm", "kMeteogramm", "meteogramm"],
  ["📷 Webcams", "kWebcams", "webcams"],
  ["〰️ Erdbeben", "kErdbeben", "erdbeben"],
  ["◎ Isobaren", "kIsobaren", "isobaren"],
  ["⚠️ Warndreiecke", "kWarnungen", "warnungen"],
  ["🌓 Tag-Nacht-Schatten", "kSchatten", "schatten"],
  ["🌌 Nordlicht", "kNordlicht", "nordlicht"],
  ["🛣 Strassenzustand", "kStrassen", "strassen"],
  ["🛰 Satellitenbild", "kSatellit", "satellit"],
];

const WEITERE: [Schluessel, string, string][] = [
  ["gpsFokus", "Beim Laden auf die GPS-Position zoomen", "Aus: die Karte zeigt ganz Island, der Standort erscheint nur als Punkt."],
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
    const wert = JSON.stringify({ ...neu, stand: VORGABEN_STAND });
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

  const haken = (k: Schluessel, name?: string) => (
    <input type="checkbox" role="switch" data-k={k} aria-label={name} checked={e[k]} disabled={!bereit || speichert} onChange={() => void umschalten(k)} style={{ width: 20, height: 20, flex: "none" }} />
  );

  return (
    <div style={{ border: "1px solid #ddd", borderRadius: "12px", padding: "24px", marginTop: 24, background: "#fff", color: "#0b1b2e" }}>
      <h3 style={{ margin: "0 0 12px", fontSize: "18px" }}>🗺️ Island-Wetterkarte</h3>
      <p style={{ margin: "0 0 12px", fontSize: 13, color: "#555" }}>Ohne Knopf bleibt der Zustand «beim Laden» fest. Am Handy bleibt der Menü-Knopf immer sichtbar. Vollbild beim Laden gilt nur für vedur.vikingfly.ch; ohne Vollbild-Knopf kommt man dort nur mit der Esc-Taste heraus.</p>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14, marginBottom: 18 }}>
        <thead>
          <tr style={{ borderBottom: "2px solid #ddd" }}>
            <th style={{ textAlign: "left", padding: "6px 0" }}>Knopf</th>
            <th style={{ padding: 6, fontSize: 12 }}>Knopf anzeigen</th>
            <th style={{ padding: 6, fontSize: 12 }}>beim Laden ein</th>
          </tr>
        </thead>
        <tbody>
          {KNOEPFE.map(([name, knopf, an]) => (
            <tr key={name} style={{ borderBottom: "1px solid #eee" }}>
              <td style={{ padding: "7px 0" }}>{name}</td>
              <td style={{ textAlign: "center" }}>{knopf ? haken(knopf, `${name}: Knopf anzeigen`) : "–"}</td>
              <td style={{ textAlign: "center" }}>{an ? haken(an, `${name}: beim Laden ein`) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {WEITERE.map(([k, text, hinweis]) => (
        <label key={k} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 14, cursor: "pointer" }}>
          {haken(k)}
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
