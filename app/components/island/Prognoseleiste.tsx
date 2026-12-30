"use client";
// Wettervorhersage für die nächsten 7 Tage ab der Zeit der Zeitleiste, in 3-Stunden-Schritten (seitlich wischbar), für einen Ort.
import { useEffect, useRef } from "react";
import type { OrtePrognose, OrtPrognose } from "../../lib/island/daten";
import { wetterSymbol, type Wettersymbol } from "../../lib/island/wettersymbol";
import { istNacht, mondPhase, type Mond } from "../../lib/island/zeit";
import type { TextSchluessel } from "../../lib/i18n/uebersetzen";
import { symbolElement } from "./symbole";

export const PROGNOSE_SCHRITTE = Array.from({ length: 7 * 8 }, (_, i) => i * 3);

/** Wochentag und Datum, z.B. «Mi 30.» */
const tagText = (ms: number, locale: string) => {
  const d = new Date(ms);
  const wochentag = d.toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" }).replace(/[.,]$/, "");
  return `${wochentag} ${d.getUTCDate()}.`;
};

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
  locale: string;
  tx: (k: TextSchluessel, w?: Record<string, string | number>) => string;
};

export default function Prognoseleiste({ daten, ab, auswahl, mitte, setAuswahl, windText, einheit, locale, tx }: Props) {
  const streifen = useRef<HTMLDivElement>(null);
  // Bei neuer Zeit oder neuem Ort wieder am Anfang beginnen
  useEffect(() => { if (streifen.current) streifen.current.scrollLeft = 0; }, [ab, auswahl]);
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
      <div ref={streifen} style={{ display: "grid", gridAutoFlow: "column", gridAutoColumns: "minmax(46px, 1fr)", overflowX: "auto", overscrollBehaviorX: "contain", textAlign: "center", fontSize: 11 }}>
        {PROGNOSE_SCHRITTE.filter((plus) => daten.zeiten[ab + plus]).map((plus, i) => {
          const j = ab + plus;
          const zeit = daten.zeiten[j];
          const h = { code: ort.code[j], temp: ort.temp[j], regen: ort.regen[j], schnee: ort.schnee[j], wolken: ort.wolken[j], wind: ort.wind[j], boe: ort.boe[j] };
          const s = wetterSymbol(h);
          const ms = Date.parse(`${zeit.slice(0, 16)}Z`);
          const nacht = istNacht(ms, ort.lat, ort.lng);
          const neuerTag = i > 0 && Number(zeit.slice(11, 13)) < 3;
          return (
            <div key={plus} title={tx(nacht && s.text === "wetter.sonnig" ? "wetter.klar" : s.text)} style={{ borderLeft: neuerTag ? "1px solid #9aabbf" : "1px solid transparent" }}>
              <div style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{tagText(ms, locale)}</div>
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
