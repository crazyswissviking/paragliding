"use client";

import type { Sondierung } from "../lib/lage/typen";
import { druckBei, feuchteSchichten, inversionen, KMH_PRO_KNOTEN, nachHoehe, richtungWort, zeitLokal } from "../lib/lage/analyse";

// ── Emagramm (Skew-T / log-p) der Radiosondierung Payerne ─────────────────
// Gezeichnet aus den dekodierten MeteoSchweiz-Messwerten (Temperatur, Taupunkt, Wind).
// x = T + K·ln(1000/p): Isothermen laufen schräg, Trockenadiabaten kippen nach links.

const TEXT = "#1f3a5a";
const TEXT2 = "#5a7391";
const TEXT3 = "#7c92ab";
const RAND = "#cfe0f2";
const ROT = "#d64545";
const ORANGE = "#e07b00";
const TUERKIS = "#1b8a7a";

const K = 45; // Schräge der Isothermen (K pro ln-Einheit des Drucks)
const P_UNTEN = 1000;
const P_OBEN = 300;

const B = 560;
const Hh = 400;
const L = 40;
const R = 74; // rechts: Windspalte
const O = 18;
const U = 28;
const PW = B - L - R;
const PH = Hh - O - U;

const ISOBAREN = [1000, 900, 800, 700, 600, 500, 400, 300];

type Props = { s: Sondierung; hBoden?: number; ortName?: string };

export default function Emagramm({ s, hBoden, ortName = "Thun" }: Props) {
  const st = nachHoehe(s.stufen).filter((x) => x.p <= P_UNTEN && x.p >= P_OBEN);
  const mitT = st.filter((x) => x.t != null);
  if (mitT.length < 5) return null;

  const pMax = Math.min(P_UNTEN, Math.ceil(mitT[0].p / 50) * 50);
  const skew = (t: number, p: number) => t + K * Math.log(1000 / p);

  // x-Bereich aus den Daten (Temperatur und Taupunkt), mit Mindestbreite
  const xs: number[] = [];
  for (const x of st) {
    if (x.t != null) xs.push(skew(x.t, x.p));
    if (x.td != null && x.td > -60) xs.push(skew(x.td, x.p));
  }
  let xMin = Math.floor((Math.min(...xs) - 3) / 5) * 5;
  let xMax = Math.ceil((Math.max(...xs) + 3) / 5) * 5;
  if (xMax - xMin < 45) {
    const m = (xMax + xMin) / 2;
    xMin = m - 22.5;
    xMax = m + 22.5;
  }
  const xX = (t: number, p: number) => L + (PW * (skew(t, p) - xMin)) / (xMax - xMin);
  const y = (p: number) => O + (PH * (Math.log(p) - Math.log(P_OBEN))) / (Math.log(pMax) - Math.log(P_OBEN));

  // Hilfsgrössen
  const hAtP = (p: number) => {
    let best = st[0];
    for (const x of st) if (Math.abs(Math.log(x.p / p)) < Math.abs(Math.log(best.p / p))) best = x;
    return best.h;
  };
  const pfad = (feld: "t" | "td", mindest = -80) => {
    let d = "";
    let neu = true;
    for (const x of st) {
      const v = x[feld];
      if (v == null || v < mindest) {
        neu = true;
        continue;
      }
      d += `${neu ? "M" : "L"}${xX(v, x.p).toFixed(1)},${y(x.p).toFixed(1)} `;
      neu = false;
    }
    return d;
  };

  // Isothermen
  const iso: { t: number; d: string; label: { x: number; y: number } | null }[] = [];
  for (let t = -120; t <= 40; t += 10) {
    const x1 = xX(t, pMax);
    const x2 = xX(t, P_OBEN);
    if (Math.max(x1, x2) < L - 1 || Math.min(x1, x2) > L + PW + 1) continue;
    iso.push({ t, d: `M${x1.toFixed(1)},${y(pMax).toFixed(1)} L${x2.toFixed(1)},${y(P_OBEN).toFixed(1)}`, label: x1 >= L && x1 <= L + PW ? { x: x1, y: y(pMax) } : null });
  }

  // Trockenadiabaten (θ in K)
  const adiab: string[] = [];
  for (let th = 230; th <= 360; th += 10) {
    let d = "";
    let n = 0;
    for (let p = pMax; p >= P_OBEN; p -= 25) {
      const t = th * Math.pow(p / 1000, 0.2857) - 273.15;
      const x = xX(t, p);
      if (x < L || x > L + PW) {
        n = 0;
        continue;
      }
      d += `${n === 0 ? "M" : "L"}${x.toFixed(1)},${y(p).toFixed(1)} `;
      n++;
    }
    if (d) adiab.push(d);
  }

  const inv = inversionen(s.stufen);
  const feucht = feuchteSchichten(s.stufen);
  const pH = (h: number) => druckBei(s.stufen, h);
  const band = (vonH: number, bisH: number, farbe: string, breite: number, xPos: number, key: string) => {
    const p1 = pH(vonH);
    const p2 = pH(bisH);
    if (p1 == null || p2 == null) return null;
    return <rect key={key} x={xPos} y={y(p2)} width={breite} height={Math.max(2, y(p1) - y(p2))} fill={farbe} opacity={0.9} rx={2} />;
  };

  // Windspalte: bei Standarddrücken
  const windStufen = [900, 850, 800, 700, 600, 500, 400, 300].filter((p) => p >= P_OBEN && p <= pMax).map((p) => {
    let best = st[0];
    for (const x of st) if (Math.abs(Math.log(x.p / p)) < Math.abs(Math.log(best.p / p))) best = x;
    return { p, s: best };
  });

  const pBoden = hBoden != null ? druckBei(s.stufen, hBoden) : null;

  return (
    <div>
      <svg viewBox={`0 0 ${B} ${Hh}`} width="100%" role="img" aria-label={`Emagramm Payerne, ${zeitLokal(s.zeit)} Uhr: Temperatur rot, Taupunkt grün-blau, Wind rechts`} style={{ display: "block", maxWidth: 640, margin: "0 auto" }}>
        <rect x={0} y={0} width={B} height={Hh} fill="#fff" />
        <clipPath id="emaClip">
          <rect x={L} y={O} width={PW} height={PH} />
        </clipPath>
        <rect x={L} y={O} width={PW} height={PH} fill="#fbfdff" stroke={RAND} />

        <g clipPath="url(#emaClip)">
          {adiab.map((d, i) => (
            <path key={`a${i}`} d={d} fill="none" stroke="#e9d9bf" strokeWidth={0.7} />
          ))}
          {iso.map((i) => (
            <path key={`i${i.t}`} d={i.d} fill="none" stroke={i.t === 0 ? "#7fb2e6" : "#dbe7f3"} strokeWidth={i.t === 0 ? 1.3 : 0.7} strokeDasharray={i.t === 0 ? "5 3" : undefined} />
          ))}
        </g>

        {/* Isobaren + Höhen */}
        {ISOBAREN.filter((p) => p <= pMax).map((p) => (
          <g key={p}>
            <line x1={L} x2={L + PW} y1={y(p)} y2={y(p)} stroke="#c3d4e6" strokeWidth={0.8} />
            <text x={L - 4} y={y(p) + 3} fontSize="9" textAnchor="end" fill={TEXT2}>{p}</text>
            <text x={L + 3} y={y(p) - 2} fontSize="8" fill={TEXT3}>{(hAtP(p) / 1000).toFixed(1)} km</text>
          </g>
        ))}
        <text x={L - 4} y={O - 6} fontSize="8" textAnchor="end" fill={TEXT3}>hPa</text>

        {/* Temperaturbeschriftung unten */}
        {iso.filter((i) => i.label && i.t % 20 === 0 && (i.label as { x: number }).x < L + PW - 10).map((i) => (
          <text key={`l${i.t}`} x={(i.label as { x: number }).x} y={Hh - U + 12} fontSize="9" textAnchor="middle" fill={i.t === 0 ? "#3d84c9" : TEXT2}>{i.t}°</text>
        ))}

        {/* Schichten: Nebel/Feuchte (grau), Inversion (orange) – als schmale Balken am linken Rand */}
        {feucht.map((f, i) => band(f.vonH, f.bisH, "#b9c6d6", 5, L + 1, `f${i}`))}
        {inv.map((v, i) => band(v.basisH, v.obenH, ORANGE, 5, L + 7, `v${i}`))}

        {/* Standort-Höhe */}
        {pBoden != null && pBoden < pMax && (
          <g>
            <line x1={L} x2={L + PW} y1={y(pBoden)} y2={y(pBoden)} stroke={TEXT3} strokeWidth={0.8} strokeDasharray="2 3" />
            <text x={L + PW - 3} y={y(pBoden) - 3} fontSize="8" textAnchor="end" fill={TEXT2}>{ortName} {Math.round(hBoden as number)} m</text>
          </g>
        )}

        {/* Kurven */}
        <g clipPath="url(#emaClip)" fill="none" strokeLinejoin="round" strokeLinecap="round">
          <path d={pfad("td", -60)} stroke={TUERKIS} strokeWidth={1.8} strokeDasharray="5 2" />
          <path d={pfad("t")} stroke={ROT} strokeWidth={2.2} />
        </g>

        {/* Windspalte */}
        <text x={L + PW + 10} y={O - 6} fontSize="8" fill={TEXT3}>Wind (km/h)</text>
        {windStufen.map(({ p, s: w }) => {
          const kmh = w.kt == null ? null : w.kt * KMH_PRO_KNOTEN;
          const cx = L + PW + 18;
          return (
            <g key={`w${p}`}>
              {w.dir != null && kmh != null ? (
                <>
                  <g transform={`translate(${cx},${y(p)}) rotate(${w.dir})`}>
                    <path d="M0,-8 L0,8 M0,8 L-3.5,2.5 M0,8 L3.5,2.5" stroke={TEXT} strokeWidth={1.4} fill="none" strokeLinecap="round" opacity={kmh < 3 ? 0.35 : 1} />
                  </g>
                  <text x={cx + 12} y={y(p) + 3} fontSize="8.5" fill={TEXT}>{Math.round(kmh)}</text>
                  <title>{`${p} hPa: ${richtungWort(w.dir)} ${Math.round(kmh)} km/h`}</title>
                </>
              ) : null}
            </g>
          );
        })}
      </svg>

      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 10.5, color: TEXT2, justifyContent: "center", marginTop: 4 }}>
        <span><b style={{ color: ROT }}>━</b> Temperatur</span>
        <span><b style={{ color: TUERKIS }}>╍</b> Taupunkt</span>
        <span><b style={{ color: "#3d84c9" }}>┅</b> 0 °C</span>
        <span><b style={{ color: ORANGE }}>▮</b> Inversion</span>
        <span><b style={{ color: "#8fa3ba" }}>▮</b> Nebel / Wolken (gesättigt)</span>
      </div>
    </div>
  );
}
