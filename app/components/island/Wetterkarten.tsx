"use client";
// Zusätzliche Wetterkarten: Bodendruck mit Fronten (Deutscher Wetterdienst) und die Windy-Karte. Wird erst beim Öffnen geladen.
import { useState } from "react";
import type { TextSchluessel } from "../../lib/i18n/uebersetzen";

const DWD = "https://www.dwd.de/DWD/wetter/wv_spez/hobbymet/wetterkarten/";
const KARTEN = [
  { id: "ana", datei: "bwk_bodendruck_na_ana.png", stunden: 0 },
  { id: "036", datei: "ico_tkboden_na_036.png", stunden: 36 },
  { id: "048", datei: "ico_tkboden_na_048.png", stunden: 48 },
];

type Props = {
  lat: number; lng: number; zoom: number;
  tx: (k: TextSchluessel, w?: Record<string, string | number>) => string;
  schliessen: () => void;
};

export default function Wetterkarten({ lat, lng, zoom, tx, schliessen }: Props) {
  const [quelle, setQuelle] = useState<"dwd" | "windy">("dwd");
  const [karte, setKarte] = useState(KARTEN[0]);
  const [fehlt, setFehlt] = useState("");
  const knopf = (an: boolean): React.CSSProperties => ({ border: "1px solid #b9cbe0", borderRadius: 999, padding: "6px 12px", fontSize: 13, fontWeight: 600, cursor: "pointer", background: an ? "#2f78c6" : "#fff", color: an ? "#fff" : "#0b1b2e" });
  const windy = `https://embed.windy.com/embed2.html?lat=${lat.toFixed(2)}&lon=${lng.toFixed(2)}&zoom=${zoom}&level=surface&overlay=wind&product=ecmwf&metricWind=m%2Fs&metricTemp=%C2%B0C&pressure=true&marker=&message=true`;

  return (
    <div role="dialog" aria-label={tx("karte.wetterkarten")} style={{ position: "absolute", inset: 0, zIndex: 10, background: "#f3f7fc", display: "flex", flexDirection: "column", padding: "calc(8px + var(--s-t, 0px)) 8px calc(8px + var(--s-b, 0px))", gap: 6 }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <button type="button" style={knopf(false)} onClick={schliessen}>✕ {tx("wk.schliessen")}</button>
        <button type="button" aria-pressed={quelle === "dwd"} style={knopf(quelle === "dwd")} onClick={() => setQuelle("dwd")}>{tx("wk.dwd")}</button>
        <button type="button" aria-pressed={quelle === "windy"} style={knopf(quelle === "windy")} onClick={() => setQuelle("windy")}>Windy</button>
      </div>
      {quelle === "dwd" ? (
        <>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {KARTEN.map((k) => (
              <button key={k.id} type="button" aria-pressed={karte.id === k.id} style={knopf(karte.id === k.id)} onClick={() => setKarte(k)}>{k.stunden ? `+${k.stunden} h` : tx("wk.analyse")}</button>
            ))}
          </div>
          <div style={{ flex: 1, minHeight: 0, overflow: "auto", background: "#fff", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center" }}>
            {fehlt === karte.id ? (
              <p style={{ padding: 16, color: "#0b1b2e", textAlign: "center" }}>{tx("wk.fehler")}</p>
            ) : (
              <a href={DWD + karte.datei} target="_blank" rel="noopener noreferrer" style={{ display: "contents" }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- direkt vom Wetterdienst, nicht umrechnen oder zwischenspeichern */}
                <img key={karte.id} src={DWD + karte.datei} alt={tx("wk.dwd")} onError={() => setFehlt(karte.id)} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
              </a>
            )}
          </div>
          <div style={{ fontSize: 11, color: "#33506f" }}>{tx("wk.quelleDwd")}</div>
        </>
      ) : (
        <iframe title="Windy" src={windy} style={{ flex: 1, minHeight: 0, width: "100%", border: 0, borderRadius: 10 }} />
      )}
    </div>
  );
}
