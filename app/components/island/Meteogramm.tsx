"use client";
// Meteogramm eines Orts aus der Stationsprognose der Veðurstofa Íslands: Wolken, Temperatur, Niederschlag, Wind.
import { useEffect, useState } from "react";
import type { OrtPrognose, Schichten } from "../../lib/island/daten";
import type { VedurReihe } from "../../lib/island/vedur";
import type { TextSchluessel } from "../../lib/i18n/uebersetzen";

type Daten = VedurReihe & { km: number; schichten: Schichten | null };
type Props = {
  orte: OrtPrognose[];
  ort: OrtPrognose; // gezeigter Ort
  auswahl: string; // "" = Ort an der Kartenmitte
  setAuswahl: (id: string) => void;
  zeit: number; // Zeit der Zeitleiste (ms)
  windText: (ms: number) => string;
  einheit: string;
  gross: boolean;
  setGross: (g: boolean) => void;
  locale: string;
  tx: (k: TextSchluessel, w?: Record<string, string | number>) => string;
};

const STUNDE = 3600_000;

export default function Meteogramm({ orte, ort, auswahl, setAuswahl, zeit, windText, einheit, gross, setGross, locale, tx }: Props) {
  const PX = gross ? 11 : 5; // Pixel je Stunde
  const s = gross ? 1.9 : 1; // Höhen
  const schrift = gross ? 12 : 9;
  // Oberkanten der Zeilen
  const G = { gesamt: 14, gesamtH: 20 * s };
  const schichtH = 11 * s;
  const sY = G.gesamt + G.gesamtH + 4; // Beginn der Schichten (oben hoch, unten tief)
  const tY = sY + 3 * (schichtH + 2) + 4, tH = 32 * s; // Temperatur
  const rY = tY + tH + 8, rH = 18 * s; // Niederschlag (Unterkante rY + rH)
  const wY = rY + rH + 6, wH = 28 * s; // Wind
  const hoehe = wY + wH + schrift + 8;
  const [stand, setStand] = useState<{ ort: string; daten: Daten | null; ab: number }>({ ort: "", daten: null, ab: 0 });
  useEffect(() => {
    let weg = false;
    fetch(`/api/island/meteogramm?ort=${encodeURIComponent(ort.id)}`)
      .then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json() as Promise<Daten>; })
      .then((daten) => { if (!weg) setStand({ ort: ort.id, daten, ab: Math.floor(Date.now() / STUNDE) * STUNDE }); })
      .catch(() => { if (!weg) setStand({ ort: ort.id, daten: null, ab: 0 }); });
    return () => { weg = true; };
  }, [ort.id]);

  const d = stand.ort === ort.id ? stand.daten : null;
  const ab = stand.ab; // Beginn: die Stunde des Ladens
  const nr = d ? d.zeit.map((z, i) => ({ z, i })).filter((x) => x.z >= ab && x.z <= ab + 7 * 24 * STUNDE) : [];
  const ende = nr.length ? nr[nr.length - 1].z : ab;
  const breite = Math.max(60, ((ende - ab) / STUNDE) * PX + 16);
  const x = (ms: number) => 8 + ((ms - ab) / STUNDE) * PX;
  const werte = (a: (number | null)[]) => nr.flatMap(({ z, i }) => (a[i] == null ? [] : [{ z, i, v: a[i] as number }]));
  const temp = d ? werte(d.temp) : [], wind = d ? werte(d.wind) : [], boe = d ? werte(d.boe) : [];
  const tMin = Math.floor(Math.min(0, ...temp.map((p) => p.v))), tMax = Math.ceil(Math.max(5, ...temp.map((p) => p.v)));
  const wMax = Math.max(10, ...wind.map((p) => p.v), ...boe.map((p) => p.v));
  const yT = (v: number) => tY + tH - 2 - ((v - tMin) / (tMax - tMin)) * (tH - schrift - 2);
  const yW = (v: number) => wY + wH - (v / wMax) * (wH - schrift);
  const linie = (p: { z: number; v: number }[], y: (v: number) => number) => p.map((q, i) => `${i ? "L" : "M"}${x(q.z).toFixed(1)},${y(q.v).toFixed(1)}`).join("");
  // Breite eines Balkens: bis zum nächsten Prognoseschritt
  const schritt = (k: number) => ((nr[k + 1]?.z ?? nr[k].z + STUNDE) - nr[k].z) / STUNDE * PX;
  const tage: number[] = [];
  for (let t = Math.ceil(ab / (24 * STUNDE)) * 24 * STUNDE; t <= ende; t += 24 * STUNDE) tage.push(t);
  // Zahlen und Pfeile nur alle 12 Stunden, damit nichts überlappt
  const marken = (p: { z: number; i: number; v: number }[]) => p.filter((q) => new Date(q.z).getUTCHours() % (gross ? 6 : 12) === 0);
  const sch = d?.schichten;
  const lagen: [TextSchluessel, (number | null)[], string][] = sch ? [["meteo.hoch", sch.hoch, "#7f8fae"], ["meteo.mittel", sch.mittel, "#5d6e90"], ["meteo.tief", sch.tief, "#3f4f70"]] : [];

  return (
    <div data-meteogramm={ort.id} style={{ borderBottom: "1px solid #dbe4ee", paddingBottom: 3, marginBottom: 3 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, fontSize: 11, color: "#5b7491" }}>
        <select value={auswahl} onChange={(e) => setAuswahl(e.target.value)} aria-label={tx("karte.prognoseOrt")} style={{ maxWidth: "55%", fontSize: 12, fontWeight: 700, color: "#0b1b2e", background: "#fff", border: "1px solid #c5d3e2", borderRadius: 6, padding: "1px 4px" }}>
          <option value="">{auswahl ? tx("karte.prognoseMitte") : `${ort.name} (${tx("karte.prognoseMitte")})`}</option>
          {orte.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <span style={{ textAlign: "right", minWidth: 0 }}>{d ? tx("meteo.station", { name: d.name, km: d.km }) : "vedur.is"}</span>
        <button type="button" onClick={() => setGross(!gross)} aria-pressed={gross} aria-label={tx(gross ? "meteo.kleiner" : "meteo.groesser")} title={tx(gross ? "meteo.kleiner" : "meteo.groesser")} style={{ flex: "none", border: "1px solid #c5d3e2", borderRadius: 6, background: "#fff", color: "#0b1b2e", fontSize: 15, lineHeight: 1, padding: "3px 8px", cursor: "pointer" }}>{gross ? "⤡" : "⤢"}</button>
      </div>
      {!d || !nr.length ? (
        <div role="status" style={{ fontSize: 12, color: "#5b7491", padding: "8px 0" }}>{stand.ort === ort.id ? tx("meteo.fehlt") : tx("meteo.laedt")}</div>
      ) : (
        <div style={{ display: "flex", gap: 4 }}>
          <svg width={gross ? 52 : 40} height={hoehe} style={{ flex: "none", fontSize: schrift }} fill="#5b7491" aria-hidden="true">
            <text x={0} y={G.gesamt + G.gesamtH / 2 + 3}>☁️ %</text>
            {lagen.map(([name], n) => <text key={name} x={0} y={sY + n * (schichtH + 2) + schichtH - 2}>{tx(name)}</text>)}
            <text x={0} y={tY + tH / 2 + 3}>°C</text>
            <text x={0} y={rY + rH - 2}>mm/h</text>
            <text x={0} y={wY + wH / 2 + 3}>{einheit}</text>
          </svg>
          <div style={{ overflowX: "auto", overscrollBehaviorX: "contain", minWidth: 0 }}>
            <svg width={breite} height={hoehe} style={{ display: "block", fontSize: schrift }} role="img" aria-label={tx("meteo.aria", { ort: ort.name })}>
              <rect x={0} y={G.gesamt} width={breite} height={G.gesamtH} fill="#d6ebfb" />
              {nr.map(({ z, i }, k) => d.wolken[i] == null ? null : <rect key={z} x={x(z)} y={G.gesamt + G.gesamtH * (1 - (d.wolken[i] as number) / 100)} width={schritt(k)} height={(G.gesamtH * (d.wolken[i] as number)) / 100} fill="#66758c"><title>{`${d.wolken[i]} %`}</title></rect>)}
              {lagen.map(([name, werteL, farbe], n) => {
                const y = sY + n * (schichtH + 2);
                return (
                  <g key={name}>
                    <rect x={0} y={y} width={breite} height={schichtH} fill="#d6ebfb" />
                    {sch!.zeit.map((z, i) => (z < ab || z > ende || !werteL[i] ? null : <rect key={z} x={x(z)} y={y} width={PX + 0.3} height={schichtH} fill={farbe} fillOpacity={(werteL[i] as number) / 100}><title>{`${tx(name)} ${werteL[i]} %`}</title></rect>))}
                  </g>
                );
              })}
              {tage.map((t) => (
                <g key={t}>
                  <line x1={x(t)} x2={x(t)} y1={0} y2={hoehe} stroke="#9aabbf" />
                  <text x={x(t) + 3} y={schrift} fontWeight={700} fill="#0b1b2e">{new Date(t).toLocaleDateString(locale, { weekday: "short", day: "numeric", timeZone: "UTC" })}</text>
                </g>
              ))}
              {tMin < 0 && <line x1={0} x2={breite} y1={yT(0)} y2={yT(0)} stroke="#9ec5ee" strokeDasharray="3 2" />}
              <path d={linie(temp, yT)} fill="none" stroke="#d9480f" strokeWidth={gross ? 2.6 : 1.8} />
              {marken(temp).map((p) => <text key={p.z} x={x(p.z)} y={yT(p.v) - 3} textAnchor="middle" fill="#a33408">{Math.round(p.v)}°</text>)}
              {nr.map(({ z, i }, k) => !d.regen[i] ? null : <rect key={z} x={x(z)} y={rY + rH * (1 - Math.min(1, (d.regen[i] as number) / 4))} width={Math.max(1, schritt(k) - 1)} height={rH * Math.min(1, (d.regen[i] as number) / 4)} fill="#2f78c6"><title>{`${d.regen[i]} mm/h`}</title></rect>)}
              <line x1={0} x2={breite} y1={rY + rH} y2={rY + rH} stroke="#c6d6e6" />
              <path d={linie(boe, yW)} fill="none" stroke="#f6a03a" strokeWidth={gross ? 1.8 : 1.2} />
              <path d={linie(wind, yW)} fill="none" stroke="#2f78c6" strokeWidth={gross ? 2.6 : 1.8} />
              {marken(wind).map((p) => <text key={p.z} x={x(p.z)} y={yW(p.v) - 3} textAnchor="middle" fill="#1d4f86">{windText(p.v)}</text>)}
              {nr.filter(({ z }) => new Date(z).getUTCHours() % (gross ? 3 : 6) === 0).map(({ z, i }) => d.richtung[i] == null ? null : <text key={z} x={x(z)} y={hoehe - 2} textAnchor="middle" fill="#33506f" transform={`rotate(${((d.richtung[i] as number) + 180) % 360} ${x(z)} ${hoehe - 2 - schrift / 3})`}>↑</text>)}
              {zeit >= ab && zeit <= ende && <line x1={x(zeit)} x2={x(zeit)} y1={12} y2={hoehe} stroke="#0b1b2e" strokeDasharray="3 2" />}
            </svg>
          </div>
        </div>
      )}
      {d && <div style={{ fontSize: 9, color: "#5b7491" }}>{tx(sch ? "meteo.quellen" : "meteo.ohneSchichten")}</div>}
    </div>
  );
}
