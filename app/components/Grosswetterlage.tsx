"use client";

import type { LageDaten } from "../lib/lage/typen";
import { zeitLokal } from "../lib/lage/analyse";

// ── Grosswetterlage (MeteoSchweiz) ────────────────────────────────────────
// Frontenkarte + Text «Allgemeine Lage» + Prognose Nordschweiz.
// Quelle: MeteoSchweiz (https://www.meteoschweiz.admin.ch)

const TEXT = "#1f3a5a";
const TEXT2 = "#5a7391";
const TEXT3 = "#7c92ab";
const RAND = "#cfe0f2";

const MS_LAGE = "https://www.meteoschweiz.admin.ch/wetter/wetter-und-klima-von-a-bis-z/grosswetterlage.html";

export default function Grosswetterlage({ lage }: { lage: LageDaten }) {
  const tage = lage.nord?.abschnitte ?? [];
  const text = lage.lage?.abschnitte.flatMap((a) => a.absaetze) ?? [];
  if (!lage.karte && !text.length && !tage.length) return null;

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {lage.karte && (
        <figure style={{ margin: 0 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lage.karte.url}
            alt="Druckverteilung und Fronten über Europa (MeteoSchweiz)"
            loading="lazy"
            style={{ display: "block", width: "100%", maxWidth: 640, margin: "0 auto", borderRadius: 8, border: `1px solid ${RAND}`, background: "#fff" }}
          />
          <figcaption style={{ fontSize: 10, color: TEXT3, textAlign: "center", marginTop: 4 }}>
            Druckverteilung und Fronten · Quelle: MeteoSchweiz
          </figcaption>
        </figure>
      )}

      {text.length > 0 && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 800, color: TEXT, marginBottom: 2 }}>
            Allgemeine Lage{lage.lage?.aktualisiert ? <span style={{ fontWeight: 400, color: TEXT2 }}> · {lage.lage.aktualisiert}</span> : null}
          </div>
          {text.map((a, i) => (
            <p key={i} style={{ margin: "0 0 4px", fontSize: 12, lineHeight: 1.5, color: TEXT }}>{a}</p>
          ))}
        </div>
      )}

      {tage.length > 0 && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 800, color: TEXT, marginBottom: 2 }}>
            Prognose Nordschweiz{lage.nord?.aktualisiert ? <span style={{ fontWeight: 400, color: TEXT2 }}> · {lage.nord.aktualisiert}</span> : null}
          </div>
          {tage.map((t, i) => (
            <div key={i} style={{ marginBottom: 4 }}>
              {t.titel && <div style={{ fontSize: 11.5, fontWeight: 700, color: TEXT2 }}>{t.titel}</div>}
              {t.absaetze.map((a, j) => (
                <p key={j} style={{ margin: "0 0 2px", fontSize: 12, lineHeight: 1.5, color: TEXT }}>{a}</p>
              ))}
            </div>
          ))}
        </div>
      )}

      <div style={{ fontSize: 10, color: TEXT3, lineHeight: 1.5 }}>
        Quelle: <a href={MS_LAGE} target="_blank" rel="noopener noreferrer" style={{ color: TEXT2 }}>MeteoSchweiz</a>
        {lage.abgerufen ? ` · abgerufen ${zeitLokal(lage.abgerufen)} Uhr` : ""}
      </div>
    </div>
  );
}
