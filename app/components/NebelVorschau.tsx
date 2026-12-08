"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { AMPEL_FARBE, AMPEL_HINTERGRUND, AMPEL_PUNKT, AMPEL_WORT, HIMMEL_ICON, HIMMEL_REGION_ICON, HIMMEL_REGION_WORT, HIMMEL_WORT, PROGNOSE_WORT, URTEIL_FARBE, URTEIL_WORT } from "../lib/nebel/darstellung";
import QuerschnittKarte from "./Querschnitt";
import type { Ampel, Beleg, NebelAntwort, RegionErgebnis, Zeitfenster } from "../lib/nebel/typen";

const NebelKarte = dynamic(() => import("./NebelKarte"), {
  ssr: false,
  loading: () => <div style={{ height: 440, display: "grid", placeItems: "center", color: "#5b7491", fontSize: 12, background: "#e9eef4", borderRadius: 12 }}>Nebelkarte wird geladen …</div>,
});

// ── Nebel-Vorschau ────────────────────────────────────────────────────────
// Webcams, Messstationen, Payerne-Sondierung, MeteoSchweiz-Text und Modell → Nebellage je Region.
// Webcam-Bilder werden nicht gespeichert oder angezeigt; es werden nur Kennzahlen berechnet.

const TEXT = "#1f3a5a";
const TEXT2 = "#5b7491";
const TEXT3 = "#8aa0b8";
const RAND = "#cfe0f2";
const BLAU = "#3a6ea5";


const zeitLokal = (iso: string) => new Date(iso).toLocaleString("de-CH", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zurich" });
const m50 = (h: number) => `${Math.round(h / 50) * 50} m`;

function bereichText(o: { von: number | null; bis: number | null } | null): string | null {
  if (!o) return null;
  if (o.von != null && o.bis != null) return `${m50(o.von)} – ${m50(o.bis)}`;
  if (o.bis != null) return `unter ${m50(o.bis)}`;
  if (o.von != null) return `über ${m50(o.von)}`;
  return null;
}

function AmpelPunkt({ a, text }: { a: Ampel; text?: string }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 700, color: AMPEL_FARBE[a], background: AMPEL_HINTERGRUND[a], borderRadius: 999, padding: "2px 9px" }}>
      <span aria-hidden>{AMPEL_PUNKT[a]}</span>
      {text ?? AMPEL_WORT[a]}
    </span>
  );
}

// Höhenschnitt: Nebelband und die Pegel (Kameras/Stationen) auf ihrer Höhe
function Hoehenschnitt({ r }: { r: RegionErgebnis }) {
  const pegel = r.belege.filter((b): b is Beleg & { hoehe: number } => (b.typ === "kamera" || b.typ === "station") && b.hoehe != null);
  const max = Math.max(2800, ...pegel.map((b) => b.hoehe + 100));
  const min = Math.min(400, r.tal - 100);
  const H = 250, W = 330, x0 = 76;
  const y = (h: number) => 8 + (1 - (h - min) / (max - min)) * (H - 16);
  const og = r.jetzt.obergrenze;
  const nebelOben = r.jetzt.klasse === "nebel" || r.jetzt.klasse === "decke" ? (og?.bis != null ? ((og.von ?? r.tal) + og.bis) / 2 : og?.von ?? null) : null;
  const sichtbar = [...pegel].sort((a, b) => b.hoehe - a.hoehe);
  // Beschriftungen entzerren (mindestens 11 px Abstand)
  // Beschriftungen entzerren: von unten nach oben mindestens 12 px Abstand
  const ys: number[] = sichtbar.map((p) => y(p.hoehe));
  for (let i = ys.length - 1; i >= 0; i--) {
    const grenze = i === ys.length - 1 ? H - 8 : ys[i + 1] - 12;
    ys[i] = Math.min(ys[i], grenze);
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 360, display: "block" }} role="img" aria-label={`Höhenschnitt ${r.name}: Nebel und Pegel`}>
      <rect x={x0} y={8} width={26} height={H - 16} rx={4} fill="#eaf3fc" />
      {nebelOben != null && <rect x={x0} y={y(nebelOben)} width={26} height={y(r.tal) - y(nebelOben)} rx={3} fill="#9aa8b8" opacity={0.75} />}
      {og?.von != null && og.bis != null && <rect x={x0 - 3} y={y(og.bis)} width={32} height={y(og.von) - y(og.bis)} fill="none" stroke="#6b7d92" strokeDasharray="3 2" />}
      {[500, 1000, 1500, 2000, 2500].filter((h) => h > min && h < max).map((h) => (
        <g key={h}>
          <line x1={x0 - 4} x2={x0} y1={y(h)} y2={y(h)} stroke={TEXT3} />
          <text x={x0 - 7} y={y(h) + 3} fontSize={9} textAnchor="end" fill={TEXT3}>{h}</text>
        </g>
      ))}
      <line x1={x0 - 6} x2={x0 + 30} y1={y(r.startMin)} y2={y(r.startMin)} stroke="#d64545" strokeDasharray="4 3" />
      <text x={x0 - 8} y={y(r.startMin) - 3} fontSize={8} textAnchor="end" fill="#d64545">Start ca. {m50(r.startMin)}</text>
      
      {sichtbar.map((b, i) => (
        <g key={`${b.typ}-${b.name}`}>
          <circle cx={x0 + 13} cy={y(b.hoehe)} r={4.5} fill={URTEIL_FARBE[b.urteil]} stroke="#fff" strokeWidth={1.2} />
          {b.typ === "station" && <rect x={x0 + 10.5} y={y(b.hoehe) - 2.5} width={5} height={5} fill={URTEIL_FARBE[b.urteil]} stroke="#fff" strokeWidth={1} />}
          <line x1={x0 + 18} x2={x0 + 34} y1={y(b.hoehe)} y2={ys[i]} stroke={RAND} />
          <text x={x0 + 37} y={ys[i] + 3} fontSize={9} fill={TEXT2}>
            {b.himmel && b.himmel !== "unklar" && b.himmel !== "dunkel" ? `${HIMMEL_ICON[b.himmel]} ` : ""}{b.name.length > 24 ? `${b.name.slice(0, 23)}…` : b.name} · {URTEIL_WORT[b.urteil]}
          </text>
        </g>
      ))}
    </svg>
  );
}

function FensterKarte({ f, aufloesung }: { f: Zeitfenster; aufloesung?: string | null }) {
  return (
    <div style={{ flex: "1 1 220px", border: `1px solid ${RAND}`, borderRadius: 12, padding: 10, background: "#fff" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, marginBottom: 4 }}>
        <strong style={{ fontSize: 12, color: TEXT }}>{f.titel}</strong>
        <AmpelPunkt a={f.ampel} text={PROGNOSE_WORT[f.ampel]} />
      </div>
      <div style={{ fontSize: 12, color: TEXT2, lineHeight: 1.5 }}>{f.text}</div>
      {aufloesung && <div style={{ fontSize: 12, color: TEXT, marginTop: 4, fontWeight: 600 }}>{aufloesung}.</div>}
    </div>
  );
}

function Detail({ r }: { r: RegionErgebnis }) {
  const og = bereichText(r.jetzt.obergrenze);
  const prog = r.prognoseObergrenze ? bereichText(r.prognoseObergrenze) : null;
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 260px", minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
            <strong style={{ fontSize: 14, color: TEXT }}>{r.name}: {r.jetzt.titel}</strong>
            <AmpelPunkt a={r.ampelJetzt} />
          </div>
          <div style={{ fontSize: 12, color: TEXT2, lineHeight: 1.55 }}>
            {r.jetzt.text}
            {og && r.jetzt.klasse !== "frei" && <> Geschätzte Obergrenze: <strong style={{ color: TEXT }}>{og}</strong>.</>}
          </div>
          <div style={{ marginTop: 6, fontSize: 12, color: TEXT, display: "flex", gap: 6, alignItems: "flex-start" }}>
            <span aria-hidden style={{ fontSize: 16, lineHeight: 1.2 }}>{HIMMEL_REGION_ICON[r.himmel.klasse]}</span>
            <span><strong>Himmel:</strong> {r.himmel.text}</span>
          </div>
          <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 12, color: TEXT, lineHeight: 1.55 }}>
            {r.flug.map((s, i) => (
              <li key={i} style={i === r.flug.length - 1 ? { color: TEXT3, fontSize: 11 } : undefined}>{s}</li>
            ))}
          </ul>
        </div>
        <div style={{ flex: "0 1 360px", width: "100%" }}>
          <Hoehenschnitt r={r} />
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {r.nacht && <FensterKarte f={r.nacht} />}
        {r.morgen && <FensterKarte f={r.morgen} aufloesung={r.aufloesung} />}
        {!r.nacht && !r.morgen && <div style={{ fontSize: 12, color: TEXT3 }}>Keine Modellprognose verfügbar.</div>}
      </div>
      {prog && r.prognoseObergrenze && (
        <div style={{ fontSize: 12, color: TEXT2 }}>
          Erwartete Nebelobergrenze morgen früh: <strong style={{ color: TEXT }}>{prog}</strong> ({r.prognoseObergrenze.quelle}).
        </div>
      )}

      <details>
        <summary style={{ cursor: "pointer", fontSize: 12, fontWeight: 700, color: BLAU }}>Belege ({r.belege.length}) – Webcams, Stationen, Modell</summary>
        <div style={{ overflowX: "auto", marginTop: 6 }}>
          <table style={{ borderCollapse: "collapse", fontSize: 11, color: TEXT, width: "100%" }}>
            <thead>
              <tr style={{ textAlign: "left", color: TEXT3 }}>
                <th style={{ padding: "3px 6px" }}>Art</th>
                <th style={{ padding: "3px 6px" }}>Name</th>
                <th style={{ padding: "3px 6px" }}>Höhe</th>
                <th style={{ padding: "3px 6px" }}>Urteil</th>
                <th style={{ padding: "3px 6px" }}>Himmel</th>
                <th style={{ padding: "3px 6px" }}>Hinweis</th>
              </tr>
            </thead>
            <tbody>
              {r.belege.map((b, i) => (
                <tr key={i} style={{ borderTop: `1px solid ${RAND}` }}>
                  <td style={{ padding: "3px 6px" }}>{{ kamera: "📷", station: "📡", sondierung: "🎈", text: "📝", modell: "🖥" }[b.typ]}</td>
                  <td style={{ padding: "3px 6px" }}>
                    {b.link ? (
                      <a href={b.link} target="_blank" rel="noopener noreferrer" style={{ color: "#3355cc" }}>{b.name}</a>
                    ) : (
                      b.name
                    )}
                  </td>
                  <td style={{ padding: "3px 6px", whiteSpace: "nowrap" }}>{b.hoehe != null ? `${b.hoehe} m` : "–"}</td>
                  <td style={{ padding: "3px 6px", whiteSpace: "nowrap" }}>
                    <span style={{ color: URTEIL_FARBE[b.urteil], fontWeight: 700 }}>● {URTEIL_WORT[b.urteil]}</span>
                  </td>
                  <td style={{ padding: "3px 6px", whiteSpace: "nowrap" }}>{b.himmel ? `${HIMMEL_ICON[b.himmel]} ${HIMMEL_WORT[b.himmel]}` : "–"}</td>
                  <td style={{ padding: "3px 6px", color: TEXT2 }}>{b.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

type Props = { nebel: NebelAntwort | null; laedt?: boolean; fehler?: boolean };

export default function NebelVorschau({ nebel, laedt = false, fehler = false }: Props) {
  const [wahl, setWahl] = useState<string>("thun");
  const kopf = (
    <div style={{ marginBottom: 10 }}>
      <div style={{ fontSize: 16, fontWeight: 800, color: TEXT }}>🌫 Nebel-Vorschau</div>
      <div style={{ fontSize: 11, color: TEXT2 }}>
        Thun · Interlaken · Simmental · Lauterbrunnental · Grindelwald
        {nebel && <> · Stand {zeitLokal(nebel.abgerufen)} Uhr · {nebel.kameras.filter((k) => k.ok).length} von {nebel.kameras.length} Webcams ausgewertet</>}
      </div>
    </div>
  );
  if (!nebel) {
    return (
      <div>
        {kopf}
        <p style={{ margin: 0, fontSize: 13, color: TEXT2 }}>
          {fehler ? "Die Nebel-Vorschau konnte gerade nicht berechnet werden. Bitte später nochmals versuchen." : laedt ? "Webcams, Stationen und Modell werden ausgewertet …" : "Keine Daten."}
        </p>
      </div>
    );
  }
  const r = nebel.regionen.find((x) => x.id === wahl) ?? nebel.regionen[0];
  return (
    <div>
      {kopf}
      <div role="tablist" aria-label="Region" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8, marginBottom: 12 }}>
        {nebel.regionen.map((x) => {
          const aktiv = x.id === r.id;
          return (
            <button
              key={x.id}
              role="tab"
              aria-selected={aktiv}
              onClick={() => setWahl(x.id)}
              style={{ textAlign: "left", cursor: "pointer", border: `2px solid ${aktiv ? AMPEL_FARBE[x.ampelJetzt] : RAND}`, background: aktiv ? AMPEL_HINTERGRUND[x.ampelJetzt] : "#fff", borderRadius: 12, padding: "8px 10px", color: TEXT }}
            >
              <div style={{ fontSize: 13, fontWeight: 800 }}>{x.name}</div>
              <div style={{ fontSize: 11, marginTop: 3 }}>Jetzt: {AMPEL_PUNKT[x.ampelJetzt]} <span style={{ color: AMPEL_FARBE[x.ampelJetzt], fontWeight: 700 }}>{AMPEL_WORT[x.ampelJetzt]}</span></div>
              <div style={{ fontSize: 11 }}>Himmel: {HIMMEL_REGION_ICON[x.himmel.klasse]} <span style={{ fontWeight: 700 }}>{HIMMEL_REGION_WORT[x.himmel.klasse]}{x.himmel.ueberNebel ? " über Nebel" : ""}</span></div>
              <div style={{ fontSize: 11 }}>Nacht/Morgen: {AMPEL_PUNKT[x.ampelMorgen]} <span style={{ color: AMPEL_FARBE[x.ampelMorgen], fontWeight: 700 }}>{PROGNOSE_WORT[x.ampelMorgen]}</span></div>
            </button>
          );
        })}
      </div>
      <div style={{ marginBottom: 14 }}>
        <NebelKarte nebel={nebel} fokus={r.id} />
      </div>
      <QuerschnittKarte querschnitte={nebel.querschnitte ?? []} />
      <div style={{ height: 14 }} />
      <Detail r={r} />
      <div style={{ marginTop: 12, display: "grid", gap: 4 }}>
        {nebel.fehler.length > 0 && (
          <div style={{ fontSize: 11, color: "#e07b00" }}>
            Nicht erreichbar: {nebel.fehler.map((f) => `${f.quelle} (${f.text})`).join(", ")}. Die Auswertung stützt sich auf die übrigen Quellen.
          </div>
        )}
        {nebel.hinweise.map((h, i) => (
          <div key={i} style={{ fontSize: 10, color: TEXT3, lineHeight: 1.5 }}>{h}</div>
        ))}
        <div style={{ fontSize: 10, color: TEXT3, lineHeight: 1.5 }}>
          Himmel: aus dem oberen Bilddrittel der Kamerabilder (blau, teils bewölkt, bedeckt); bei Nebel zählen nur Kameras oberhalb der Nebelgrenze. Ampel «Jetzt»: 🟢 kein Nebel · 🟡 Hochnebel/Dunst · 🟠 Nebel im Tal, Startplätze darüber (Landeplatz im Nebel) · 🔴 Nebel reicht bis zu den Startplätzen oder Obergrenze unbekannt. Ampel «Nacht/Morgen» (Modell, ohne Höhenangabe): 🟢 kein Nebel erwartet · 🟡 stellenweise Nebelgefahr · 🟠 Nebel wahrscheinlich · 🔴 Nebel sehr wahrscheinlich.
          Quellen: Webcams (Betreiber in der Belegtabelle verlinkt), MeteoSchweiz (Messnetz, Prognose Nordschweiz, Sondierung Payerne), Open-Meteo, Messnetze von SLF, Windline u. a. Orientierungshilfe – kein Ersatz für die eigene Beurteilung vor Ort.
        </div>
      </div>
    </div>
  );
}
