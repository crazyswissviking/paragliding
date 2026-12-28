"use client";
// Warndreiecke auf der Island-Karte: erscheinen nur, wenn eine Quelle etwas meldet, und führen auf deren Seite.
import { useEffect, useState } from "react";
import type { Warnung } from "../../lib/island/daten";
import type { TextSchluessel } from "../../lib/i18n/uebersetzen";
import type { Sprache } from "../../lib/i18n/sprachen";

type Tx = (k: TextSchluessel, w?: Record<string, string | number>) => string;
type Hinweise = { safetravel: number | null; strassen: number | null }; // null = Quelle nicht erreichbar
const FARBE = ["", "#ffcc00", "#f28c28", "#d93025"];

function Dreieck({ farbe }: { farbe: string }) {
  return (
    <svg width="18" height="16" viewBox="0 0 18 16" aria-hidden="true" style={{ flex: "none" }}>
      <path d="M9 1 17 15H1Z" fill={farbe} stroke="#0b1b2e" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M9 5.6v4.2" stroke="#0b1b2e" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="9" cy="12.4" r="1.1" fill="#0b1b2e" />
    </svg>
  );
}

export default function Warndreiecke({ warnungen, vedurFehlt, sprache, tx }: { warnungen: Warnung[]; vedurFehlt: boolean; sprache: Sprache; tx: Tx }) {
  const [hinweise, setHinweise] = useState<Hinweise | null>(null);
  useEffect(() => {
    let weg = false;
    const laden = () => fetch("/api/island/hinweise")
      .then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json() as Promise<Hinweise>; })
      .then((h) => { if (!weg) setHinweise(h); })
      .catch(() => { if (!weg) setHinweise({ safetravel: null, strassen: null }); });
    laden();
    const id = setInterval(() => { if (!document.hidden) laden(); }, 10 * 60_000);
    return () => { weg = true; clearInterval(id); };
  }, []);

  const quellen = [
    { id: "vedur", name: "vedur.is", url: sprache === "is" ? "https://www.vedur.is/vidvaranir" : "https://en.vedur.is/alerts", anzahl: vedurFehlt ? null : warnungen.length, farbe: FARBE[Math.max(1, ...warnungen.map((w) => w.stufe))], was: "warn.wetter" as const },
    { id: "safetravel", name: "safetravel.is", url: "https://safetravel.is/", anzahl: hinweise ? hinweise.safetravel : 0, farbe: FARBE[2], was: "warn.safetravel" as const },
    { id: "strassen", name: "umferdin.is", url: sprache === "is" ? "https://umferdin.is/" : "https://umferdin.is/en", anzahl: hinweise ? hinweise.strassen : 0, farbe: FARBE[3], was: "warn.gesperrt" as const },
  ].filter((q) => q.anzahl !== 0);
  if (!quellen.length) return null;

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {quellen.map((q) => {
        const text = q.anzahl == null ? tx("warn.unbekannt", { quelle: q.name }) : tx(q.was, { n: q.anzahl });
        return (
          <a key={q.id} href={q.url} target="_blank" rel="noopener noreferrer" title={text} aria-label={`${text} – ${q.name}`}
            style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "rgba(255,255,255,0.96)", color: "#0b1b2e", borderRadius: 999, padding: "4px 10px", fontSize: 12, fontWeight: 700, textDecoration: "none", boxShadow: "0 1px 4px rgba(0,0,0,.3)" }}>
            <Dreieck farbe={q.anzahl == null ? "#c7ced6" : q.farbe} />
            {q.name}{q.anzahl == null ? " ?" : ` · ${q.anzahl}`}
          </a>
        );
      })}
    </div>
  );
}
