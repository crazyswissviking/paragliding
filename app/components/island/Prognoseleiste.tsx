"use client";
// Wettervorhersage für die nächsten 24 Stunden ab der Zeit der Zeitleiste, in 3-Stunden-Schritten, für einen Ort.
import { useEffect, useRef } from "react";
import type { OrtePrognose, OrtPrognose } from "../../lib/island/daten";
import { wetterSymbol, type Wettersymbol } from "../../lib/island/wettersymbol";
import { istNacht, mondPhase, type Mond } from "../../lib/island/zeit";
import type { TextSchluessel } from "../../lib/i18n/uebersetzen";
import { symbolElement } from "./symbole";

export const PROGNOSE_SCHRITTE = [0, 3, 6, 9, 12, 15, 18, 21];

/** Der Ort, der der Kartenmitte am nächsten liegt (Längengrade zählen auf 65° Nord weniger als halb so viel) */
export function naechsterOrt(orte: OrtPrognose[], lat: number, lng: number): OrtPrognose | undefined {
  const d = (o: OrtPrognose) => (o.lat - lat) ** 2 + ((o.lng - lng) * 0.42) ** 2;
  return [...orte].sort((a, b) => d(a) - d(b))[0];
}

function Bild({ symbol, mond }: { symbol: Wettersymbol; mond: Mond | null }) {
  const ref = useRef<HTMLSpanElement>(null);
  const anteil = mond ? Math.round(mond.anteil * 100) : -1;
  useEffect(() => {
    ref.current?.replaceChildren(symbolElement(symbol, mond, 19));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- neu zeichnen nur, wenn sich das Aussehen ändert
  }, [symbol.emoji, symbol.text, anteil]);
  return <span ref={ref} style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 24, fontSize: 20, lineHeight: 1.2 }} />;
}

type Props = {
  daten: OrtePrognose;
  ab: number; // Stundenindex in daten.zeiten, -1 = ausserhalb
  auswahl: string; // Orts-id, "" = Ort an der Kartenmitte
  mitte: { lat: number; lng: number };
  setAuswahl: (id: string) => void;
  windText: (ms: number | null) => string;
  einheit: string;
  tx: (k: TextSchluessel, w?: Record<string, string | number>) => string;
};

export default function Prognoseleiste({ daten, ab, auswahl, mitte, setAuswahl, windText, einheit, tx }: Props) {
  const nah = naechsterOrt(daten.orte, mitte.lat, mitte.lng);
  const ort = daten.orte.find((o) => o.id === auswahl) ?? nah;
  if (!ort || ab < 0) return null;
  return (
    <div data-prognose={ort.id} style={{ borderBottom: "1px solid #dbe4ee", paddingBottom: 3, marginBottom: 3 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, fontSize: 11, color: "#5b7491" }}>
        <select value={auswahl} onChange={(e) => setAuswahl(e.target.value)} aria-label={tx("karte.prognoseOrt")} style={{ maxWidth: "75%", fontSize: 12, fontWeight: 700, color: "#0b1b2e", background: "#fff", border: "1px solid #c5d3e2", borderRadius: 6, padding: "1px 4px" }}>
          <option value="">{nah?.name} ({tx("karte.prognoseMitte")})</option>
          {daten.orte.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <span>°C · {einheit}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${PROGNOSE_SCHRITTE.length}, minmax(0, 1fr))`, textAlign: "center", fontSize: 11 }}>
        {PROGNOSE_SCHRITTE.map((plus) => {
          const j = ab + plus;
          const zeit = daten.zeiten[j];
          if (!zeit) return <div key={plus} style={{ alignSelf: "center", color: "#9aabbf" }}>–</div>;
          const h = { code: ort.code[j], temp: ort.temp[j], regen: ort.regen[j], schnee: ort.schnee[j], wolken: ort.wolken[j], wind: ort.wind[j], boe: ort.boe[j] };
          const s = wetterSymbol(h);
          const ms = Date.parse(`${zeit.slice(0, 16)}Z`);
          const nacht = istNacht(ms, ort.lat, ort.lng);
          return (
            <div key={plus} title={tx(nacht && s.text === "wetter.sonnig" ? "wetter.klar" : s.text)}>
              <div style={{ color: "#5b7491" }}>{zeit.slice(11, 13)}</div>
              <Bild symbol={s} mond={nacht ? mondPhase(ms) : null} />
              <div style={{ fontWeight: 700 }}>{h.temp == null ? "–" : `${Math.round(h.temp)}°`}</div>
              <div style={{ color: s.wind ? "#c5221f" : "#5b7491", fontSize: 10 }}>{windText(h.wind)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
