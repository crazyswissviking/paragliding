"use client";

import { useRef, useState } from "react";
import { richtungKurz, SEE_HOEHE, type Querschnitt, type Schicht } from "../lib/nebel/querschnitt";

// Querschnitt durch das Thunersee-Becken (Niederhorn – See – Niesen), schematisch.
// Zeigt Nebel-/Wolkenschichten, Temperatur- und Taupunktprofil, 0-°C-Grenze, Inversion und Wind je Höhe.
// Daten: Radiosonde Payerne (Emagramm), Open-Meteo Druckflächen, Webcams.

const TEXT = "#1f3a5a";
const TEXT2 = "#5b7491";
const RAND = "#cfe0f2";
const FONT = "system-ui, -apple-system, Segoe UI, sans-serif";

const B = 780; // Breite
const HOE = 470; // Höhe
const PX0 = 54, PX1 = 458; // Plotbereich (Querschnitt)
const PY0 = 62, PY1 = 412; // oben/unten
const H_UNTEN = 400;
const EM0 = 474, EM1 = 614; // Mini-Emagramm
const WI0 = 626, WI1 = 770; // Windspalte

// Schematisches Gelände (km quer zum Becken NNW → SSE, Höhe m ü. M.): Niederhorn – Beatenberg – Thunersee – Spiez – Niesen
const KM_MAX = 30;
const GELAENDE: [number, number][] = [
  [0, 1700], [1.6, 1963], [3.6, 1560], [5.2, 1150], [6.8, 850], [8.4, 650], [9.6, 570], [10.4, SEE_HOEHE],
  [14.4, SEE_HOEHE], [15.2, 575], [16.6, 640], [18, 720], [19.4, 960], [21.4, 1450], [24, 1980], [26, 2362], [28, 2050], [30, 1700],
];
const ORTE: { km: number; h: number; name: string; anker?: "start" | "end" | "middle" }[] = [
  { km: 2.3, h: 1963, name: "Niederhorn", anker: "start" },
  { km: 12.4, h: SEE_HOEHE, name: "Thunersee", anker: "middle" },
  { km: 16.6, h: 640, name: "Spiez", anker: "middle" },
  { km: 26, h: 2362, name: "Niesen", anker: "middle" },
];

const x = (km: number) => PX0 + (km / KM_MAX) * (PX1 - PX0);

export const schichtFarbe = (s: Schicht) => (s.art === "nebel" ? { f: "#e9eef3", o: 0.92, r: "#9aa9b9" } : s.art === "hochnebel" ? { f: "#d5dce4", o: 0.9, r: "#8696a8" } : { f: "#e4e9ef", o: 0.85, r: "#8d9cae" });
export const schichtName = (s: Schicht) => (s.art === "nebel" ? "Nebel" : s.art === "hochnebel" ? "Hochnebel" : "Wolken");
const m50 = (h: number) => `${Math.round(h / 50) * 50} m`;
const grad = (t: number) => `${t.toFixed(1).replace("-", "−")} °C`;

function wellenPfad(x0: number, x1: number, yOben: number, yUnten: number, ampl = 3): string {
  const n = 34;
  const w = (x1 - x0) / n;
  let o = `M${x0},${yOben.toFixed(1)}`;
  for (let i = 1; i <= n; i++) o += ` Q${(x0 + w * (i - 0.5)).toFixed(1)},${(yOben + (i % 2 ? -ampl : ampl)).toFixed(1)} ${(x0 + w * i).toFixed(1)},${yOben.toFixed(1)}`;
  o += ` L${x1},${yUnten.toFixed(1)}`;
  for (let i = n - 1; i >= 0; i--) o += ` Q${(x0 + w * (i + 0.5)).toFixed(1)},${(yUnten + (i % 2 ? ampl : -ampl)).toFixed(1)} ${(x0 + w * i).toFixed(1)},${yUnten.toFixed(1)}`;
  return `${o} Z`;
}

export function QuerschnittBild({ q, svgRef }: { q: Querschnitt; svgRef?: React.Ref<SVGSVGElement> }) {
  const hmax = q.schichten.some((s) => s.bis > 2700) || q.temps.some((t) => t.h > 3000) || q.winde.some((w) => w.h > 3000) ? 3600 : 3000;
  const y = (h: number) => PY1 - ((Math.min(Math.max(h, H_UNTEN), hmax) - H_UNTEN) / (hmax - H_UNTEN)) * (PY1 - PY0);
  const nacht = q.id === "nacht";
  const frueh = q.id === "frueh";
  const himmelOben = nacht ? "#14233a" : frueh ? "#5d6f93" : "#7fb2e0";
  const himmelUnten = nacht ? "#2a3c59" : frueh ? "#e7b9a0" : "#d9ecfa";
  const textAufHimmel = nacht ? "#e8f0fa" : TEXT;
  const gid = `q-${q.id}`;
  const sichtbarOben = hmax - 160; // damit Beschriftungen nicht in die Spaltenüberschrift laufen
  const temps = q.temps.filter((t) => t.h <= sichtbarOben);
  const winde = q.winde.filter((w) => w.h <= sichtbarOben);

  // Mini-Emagramm: Temperatur −20 … +20 °C
  const tmin = -20, tmax = 20;
  const ex = (t: number) => EM0 + ((Math.min(Math.max(t, tmin), tmax) - tmin) / (tmax - tmin)) * (EM1 - EM0);
  const kurve = (feld: "t" | "td") => {
    const p = q.punkte.filter((a) => a[feld] != null && a.h <= hmax + 100);
    return p.map((a, i) => `${i ? "L" : "M"}${ex(a[feld] as number).toFixed(1)},${y(a.h).toFixed(1)}`).join(" ");
  };

  const gelaendePfad = `M${x(0)},${PY1 + 1} ` + GELAENDE.map(([km, h]) => `L${x(km).toFixed(1)},${y(h).toFixed(1)}`).join(" ") + ` L${x(KM_MAX)},${PY1 + 1} Z`;
  const seeX0 = x(10.4), seeX1 = x(14.4);
  const gitter = [500, 1000, 1500, 2000, 2500, 3000, 3500].filter((h) => h > H_UNTEN && h < hmax);

  // Beschriftung der Schichtgrenzen: von oben nach unten, mindestens 12 px Abstand
  const marken: { h: number; text: string; fett: boolean }[] = [];
  for (const s of q.schichten) {
    marken.push({ h: s.bis, text: `${schichtName(s)}-Obergrenze ${m50(s.bis)}`, fett: true });
    if (s.von > SEE_HOEHE + 80) marken.push({ h: s.von, text: `${schichtName(s)}-Untergrenze ${m50(s.von)}`, fett: true });
  }
  marken.sort((a, b) => b.h - a.h);
  let letzte = -99;
  const markenY = marken.map((m) => {
    let yy = y(m.h);
    if (yy - letzte < 13) yy = letzte + 13;
    letzte = yy;
    return { ...m, yy };
  });

  return (
    <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${B} ${HOE}`} width="100%" role="img" aria-label={`Querschnitt Thunersee: ${q.titel}. ${q.zusammenfassung.join(" ")}`} style={{ display: "block", maxWidth: B, fontFamily: FONT }}>
      <defs>
        <linearGradient id={`${gid}-himmel`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={himmelOben} />
          <stop offset="1" stopColor={himmelUnten} />
        </linearGradient>
        <linearGradient id={`${gid}-fels`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a8f86" />
          <stop offset="1" stopColor="#5d655b" />
        </linearGradient>
        <clipPath id={`${gid}-plot`}>
          <rect x={PX0} y={PY0} width={PX1 - PX0} height={PY1 - PY0} />
        </clipPath>
      </defs>
      <rect x="0" y="0" width={B} height={HOE} fill="#ffffff" />
      <text x="14" y="24" fontSize="16" fontWeight="700" fill={TEXT}>Querschnitt Thunersee – {q.titel}</text>
      <text x="14" y="42" fontSize="11" fill={TEXT2}>{q.untertitel}</text>

      {/* Himmel */}
      <rect x={PX0} y={PY0} width={PX1 - PX0} height={PY1 - PY0} fill={`url(#${gid}-himmel)`} />
      {gitter.map((h) => (
        <g key={h}>
          <line x1={PX0} x2={PX1} y1={y(h)} y2={y(h)} stroke={nacht ? "#ffffff" : "#ffffff"} strokeOpacity={nacht ? 0.16 : 0.5} strokeDasharray="2 4" />
          <text x={PX0 - 6} y={y(h) + 3.5} fontSize="10" textAnchor="end" fill={TEXT2}>{h}</text>
        </g>
      ))}
      <text x={PX0 - 6} y={PY1 + 3.5} fontSize="10" textAnchor="end" fill={TEXT2}>{H_UNTEN}</text>
      <text x="8" y={PY0 - 8} fontSize="10" fill={TEXT2}>m ü. M.</text>

      {/* Schichten (hinter dem Gelände) */}
      <g clipPath={`url(#${gid}-plot)`}>
        {q.schichten.map((s, i) => {
          const c = schichtFarbe(s);
          const yo = y(s.bis), yu = y(s.von);
          return s.art === "nebel" ? (
            <g key={i}>
              <rect x={PX0} y={yo} width={PX1 - PX0} height={Math.max(2, yu - yo)} fill={c.f} fillOpacity={c.o} />
              <path d={wellenPfad(PX0, PX1, yo, yo + 1, 2.2)} fill={c.f} fillOpacity={c.o} stroke={c.r} strokeWidth="0.6" />
            </g>
          ) : (
            <g key={i}>
              <path d={wellenPfad(PX0, PX1, yo, yu, 5)} fill={c.f} fillOpacity={c.o} stroke={c.r} strokeWidth="0.8" />
            </g>
          );
        })}
        {/* Inversion */}
        {q.inversionen.slice(0, 2).map((v, i) => (
          <rect key={i} x={PX1 - 8} y={y(v.obenH)} width={8} height={Math.max(3, y(v.basisH) - y(v.obenH))} fill="#e8812b" fillOpacity={0.85} />
        ))}
        {/* 0 °C */}
        {q.nullgrad.map((h, i) => (
          <line key={i} x1={PX0} x2={PX1} y1={y(h)} y2={y(h)} stroke="#2f6fd0" strokeWidth="1.4" strokeDasharray="7 4" />
        ))}
      </g>

      {/* See und Gelände */}
      <path d={gelaendePfad} fill={`url(#${gid}-fels)`} />
      <rect x={seeX0} y={y(SEE_HOEHE)} width={seeX1 - seeX0} height={PY1 - y(SEE_HOEHE)} fill="#3d86c6" />
      <rect x={seeX0} y={y(SEE_HOEHE)} width={seeX1 - seeX0} height="1.6" fill="#a9d4f3" />
      {/* Nebel über dem Gelände leicht durchscheinend (Boden im Nebel) */}
      {q.schichten
        .filter((s) => s.art === "nebel")
        .map((s, i) => (
          <path key={i} d={gelaendePfad} fill="#e9eef3" fillOpacity={0.45} clipPath={`url(#${gid}-nebel${i})`} />
        ))}
      {q.schichten
        .filter((s) => s.art === "nebel")
        .map((s, i) => (
          <clipPath key={i} id={`${gid}-nebel${i}`}>
            <rect x={PX0} y={y(s.bis)} width={PX1 - PX0} height={Math.max(1, PY1 - y(s.bis))} />
          </clipPath>
        ))}
      {ORTE.map((o) => (
        <g key={o.name}>
          <text x={x(o.km)} y={o.name === "Thunersee" ? y(SEE_HOEHE) + 18 : o.name === "Niederhorn" ? y(o.h) + 4 : y(o.h) - 5} fontSize="10" fontWeight="600" textAnchor={o.anker ?? "middle"} fill={o.name === "Thunersee" ? "#ffffff" : TEXT} stroke={o.name === "Thunersee" ? "none" : "#ffffff"} strokeWidth={o.name === "Thunersee" ? 0 : 3} paintOrder="stroke">
            {o.name === "Thunersee" ? "Thunersee 558 m" : `${o.name} ${o.h}`}
          </text>
        </g>
      ))}
      <text x={PX0 + 4} y={PY1 - 4} fontSize="9" fill="#ffffff" fillOpacity="0.9">NNW</text>
      <text x={PX1 - 4} y={PY1 - 4} fontSize="9" textAnchor="end" fill="#ffffff" fillOpacity="0.9">SSO</text>

      {/* Beschriftungen der Schichtgrenzen */}
      {markenY.map((m, i) => (
        <g key={i}>
          <line x1={PX0} x2={PX0 + 14} y1={y(m.h)} y2={y(m.h)} stroke={TEXT} strokeWidth="1" />
          <text x={PX0 + 18} y={m.yy + 3.5} fontSize="10.5" fontWeight={m.fett ? 700 : 500} fill={textAufHimmel} stroke={nacht ? "#14233a" : "#ffffff"} strokeWidth="3" paintOrder="stroke">{m.text}</text>
        </g>
      ))}
      {q.nullgrad.map((h, i) => (
        <text key={i} x={PX1 - 12} y={y(h) - 4} fontSize="10.5" fontWeight="700" textAnchor="end" fill="#1d55a8" stroke="#ffffff" strokeWidth="3" paintOrder="stroke">0 °C bei {m50(h)}</text>
      ))}
      {q.inversionen.slice(0, 2).map((v, i) => (
        <text key={i} x={PX1 - 12} y={y((v.basisH + v.obenH) / 2) + 3.5} fontSize="10" fontWeight="700" textAnchor="end" fill="#b2530b" stroke="#ffffff" strokeWidth="3" paintOrder="stroke">Inversion +{v.dT} K</text>
      ))}
      <rect x={PX0} y={PY0} width={PX1 - PX0} height={PY1 - PY0} fill="none" stroke={RAND} />

      {/* Mini-Emagramm */}
      <rect x={EM0} y={PY0} width={EM1 - EM0} height={PY1 - PY0} fill="#f6f9fd" stroke={RAND} />
      <text x={(EM0 + EM1) / 2} y={PY0 - 8} fontSize="10" fontWeight="700" textAnchor="middle" fill={TEXT}>Temperatur</text>
      {[-20, -10, 0, 10, 20].map((t) => (
        <g key={t}>
          <line x1={ex(t)} x2={ex(t)} y1={PY0} y2={PY1} stroke={t === 0 ? "#2f6fd0" : RAND} strokeDasharray={t === 0 ? "5 3" : undefined} />
          <text x={ex(t)} y={PY1 + 12} fontSize="9" textAnchor="middle" fill={TEXT2}>{t === 0 ? "0" : t}</text>
        </g>
      ))}
      {gitter.map((h) => (
        <line key={h} x1={EM0} x2={EM1} y1={y(h)} y2={y(h)} stroke={RAND} strokeOpacity="0.7" />
      ))}
      <path d={kurve("td")} fill="none" stroke="#2a8f5b" strokeWidth="1.8" strokeDasharray="4 2" />
      <path d={kurve("t")} fill="none" stroke="#d6452d" strokeWidth="2.2" />
      {q.schichten.map((s, i) => (
        <rect key={i} x={EM0} y={y(s.bis)} width={5} height={Math.max(2, y(s.von) - y(s.bis))} fill="#8696a8" />
      ))}
      {temps.map((t) => (
        <g key={t.h}>
          <circle cx={ex(t.t)} cy={y(t.h)} r="2.8" fill="#d6452d" stroke="#ffffff" strokeWidth="1" />
          <text x={ex(t.t) + (t.t > 8 ? -6 : 6)} y={y(t.h) - 5} fontSize="10" fontWeight="700" textAnchor={t.t > 8 ? "end" : "start"} fill="#a82f1b" stroke="#f6f9fd" strokeWidth="2.5" paintOrder="stroke">{grad(t.t)}</text>
        </g>
      ))}
      <text x={EM0 + 4} y={PY1 + 26} fontSize="9" fill="#d6452d">— Temperatur</text>
      <text x={EM0 + 70} y={PY1 + 26} fontSize="9" fill="#2a8f5b">- - Taupunkt</text>

      {/* Wind */}
      <rect x={WI0} y={PY0} width={WI1 - WI0} height={PY1 - PY0} fill="#f6f9fd" stroke={RAND} />
      <text x={(WI0 + WI1) / 2} y={PY0 - 8} fontSize="10" fontWeight="700" textAnchor="middle" fill={TEXT}>Wind</text>
      {winde.map((w) => {
        const cy = y(w.h);
        const cx = WI0 + 52;
        const rot = (w.dir + 180) % 360; // Pfeil zeigt in Strömungsrichtung
        const len = w.kmh < 3 ? 0 : Math.min(20, 8 + w.kmh * 0.35);
        return (
          <g key={w.h}>
            {len === 0 ? <circle cx={cx} cy={cy} r="4" fill="none" stroke={TEXT2} strokeWidth="1.4" /> : (
              <g transform={`translate(${cx} ${cy}) rotate(${rot})`}>
                <line x1="0" y1={len / 2} x2="0" y2={-len / 2} stroke={w.kmh >= 25 ? "#c4472a" : TEXT} strokeWidth="2" />
                <path d={`M0,${-len / 2 - 3} L-4.5,${-len / 2 + 5} L4.5,${-len / 2 + 5} Z`} fill={w.kmh >= 25 ? "#c4472a" : TEXT} />
              </g>
            )}
            <text x={WI0 + 6} y={cy + 3.5} fontSize="9" fill={TEXT2}>{w.h} m</text>
            <text x={cx + 18} y={cy - 1} fontSize="10.5" fontWeight="700" fill={TEXT}>{w.kmh < 3 ? "windstill" : `${richtungKurz(w.dir)} ${w.kmh}`}</text>
            <text x={cx + 18} y={cy + 10} fontSize="8.5" fill={TEXT2}>{w.kmh < 3 ? "" : "km/h"}</text>
          </g>
        );
      })}

      <text x="14" y={HOE - 12} fontSize="9" fill={TEXT2}>Schematischer Querschnitt (Gelände vereinfacht, nicht massstäblich) · Daten: {q.quelle === "sondierung" ? "MeteoSchweiz Emagramm Payerne" : "Open-Meteo Modell"} · VikingFly</text>
    </svg>
  );
}

// ── PNG-Export ────────────────────────────────────────────────────────────
export async function svgAlsPng(svg: SVGSVGElement, dateiname: string): Promise<void> {
  const klon = svg.cloneNode(true) as SVGSVGElement;
  klon.setAttribute("width", String(B * 2));
  klon.setAttribute("height", String(HOE * 2));
  const quelle = new XMLSerializer().serializeToString(klon);
  const url = URL.createObjectURL(new Blob([quelle], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    await new Promise<void>((ok, fehl) => {
      img.onload = () => ok();
      img.onerror = () => fehl(new Error("Bild konnte nicht erzeugt werden"));
      img.src = url;
    });
    const c = document.createElement("canvas");
    c.width = B * 2;
    c.height = HOE * 2;
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("Canvas nicht verfügbar");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((ok) => c.toBlob(ok, "image/png"));
    if (!blob) throw new Error("PNG konnte nicht erzeugt werden");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = dateiname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ── Karte mit Zeit-Tabs ───────────────────────────────────────────────────
export default function QuerschnittKarte({ querschnitte }: { querschnitte: Querschnitt[] }) {
  const [wahl, setWahl] = useState(0);
  const [fehler, setFehler] = useState<string | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  if (!querschnitte.length) return null;
  const q = querschnitte[Math.min(wahl, querschnitte.length - 1)];

  const speichern = () => {
    setFehler(null);
    if (!ref.current) return;
    svgAlsPng(ref.current, `querschnitt-thunersee-${q.id}.png`).catch((e: unknown) => setFehler(e instanceof Error ? e.message : "Export fehlgeschlagen"));
  };

  return (
    <section aria-label="Querschnitt Thunersee" style={{ marginTop: 14, background: "#fff", border: `1px solid ${RAND}`, borderRadius: 12, padding: 12 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 8 }}>
        <strong style={{ color: TEXT, fontSize: 14 }}>Querschnitt Thunersee</strong>
        <span style={{ flex: 1 }} />
        {querschnitte.map((k, i) => (
          <button key={k.id} type="button" onClick={() => setWahl(i)} aria-pressed={i === wahl} style={{ border: `1px solid ${i === wahl ? "#3a6ea5" : RAND}`, background: i === wahl ? "#3a6ea5" : "#fff", color: i === wahl ? "#fff" : TEXT, borderRadius: 999, padding: "4px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
            {k.titel}
          </button>
        ))}
      </div>
      <div style={{ overflowX: "auto" }}>
        <QuerschnittBild q={q} svgRef={ref} />
      </div>
      <ul style={{ margin: "10px 0 0", paddingLeft: 18, fontSize: 12.5, color: TEXT, lineHeight: 1.5 }}>
        {q.zusammenfassung.map((z, i) => (
          <li key={i}>{z}</li>
        ))}
      </ul>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginTop: 8 }}>
        <button type="button" onClick={speichern} style={{ border: `1px solid ${RAND}`, background: "#f3f8fe", color: TEXT, borderRadius: 8, padding: "5px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
          Bild speichern (PNG)
        </button>
        {fehler && <span role="alert" style={{ color: "#b3261e", fontSize: 12 }}>{fehler}</span>}
      </div>
      {q.hinweise.map((h, i) => (
        <p key={i} style={{ margin: "6px 0 0", fontSize: 11, color: TEXT2 }}>{h}</p>
      ))}
    </section>
  );
}
