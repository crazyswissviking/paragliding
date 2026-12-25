"use client";
// Warnhinweis auf der Island-Karte: zeigt, ob die Veðurstofa Íslands Warnungen herausgegeben hat (CAP), und listet sie auf.
import type { Warnung } from "../../lib/island/daten";
import type { TextSchluessel } from "../../lib/i18n/uebersetzen";
import { FORMAT_LOCALE, type Sprache } from "../../lib/i18n/sprachen";

type Tx = (k: TextSchluessel, w?: Record<string, string | number>) => string;
const FARBE = ["", "#e6b800", "#f28c28", "#d93025"];
const STUFE: TextSchluessel[] = ["warn.gelb", "warn.gelb", "warn.orange", "warn.rot"];

const zeit = (iso: string | null, sprache: Sprache) =>
  iso ? new Date(iso).toLocaleString(FORMAT_LOCALE[sprache], { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) : "";

const Links = ({ tx }: { tx: Tx }) => (
  <span>
    <a href="https://www.vedur.is/" target="_blank" rel="noopener noreferrer" style={{ color: "inherit" }}>vedur.is</a> ·{" "}
    <a href="https://umferdin.is/" target="_blank" rel="noopener noreferrer" style={{ color: "inherit" }}>{tx("warn.strassen")}</a>
  </span>
);

export default function WarnBanner({ status, daten, offen, setOffen, sprache, tx }: {
  status: "laedt" | "ok" | "fehler";
  daten: { abgerufen: string; warnungen: Warnung[] } | null;
  offen: boolean;
  setOffen: (f: (v: boolean) => boolean) => void;
  sprache: Sprache;
  tx: Tx;
}) {
  const pille: React.CSSProperties = { alignSelf: "flex-start", maxWidth: "100%", borderRadius: 12, padding: "5px 10px", fontSize: 12, fontWeight: 600, boxShadow: "0 1px 4px rgba(0,0,0,.2)" };
  if (status === "laedt") return null;
  if (status === "fehler") {
    return <div style={{ ...pille, background: "#fff3e0", color: "#7a4300", border: "1px solid #f0c27a" }}>⚠️ {tx("warn.fehler")} <Links tx={tx} /></div>;
  }
  const w = daten?.warnungen ?? [];
  if (!w.length) {
    return <div style={{ ...pille, background: "rgba(232,248,236,.96)", color: "#1b5e2f", border: "1px solid #a8d8b5" }}>✅ {tx("warn.keine")} · <Links tx={tx} /></div>;
  }
  const hoechste = Math.max(...w.map((x) => x.stufe));
  const text = (x: Warnung) => (sprache === "is" ? x.texte.is ?? x.texte.en : x.texte.en ?? x.texte.is);
  return (
    <div style={{ alignSelf: "flex-start", maxWidth: "100%", display: "flex", flexDirection: "column", gap: 4 }}>
      <button
        type="button"
        aria-expanded={offen}
        onClick={() => setOffen((v) => !v)}
        style={{ ...pille, cursor: "pointer", border: `2px solid ${FARBE[hoechste]}`, background: "#fff", color: "#0b1b2e", textAlign: "left" }}
      >
        ⚠️ {tx("warn.anzahl", { n: w.length })} · {tx(STUFE[hoechste])} {offen ? "▴" : "▾"}
      </button>
      {offen && (
        <div style={{ ...pille, maxHeight: 240, overflowY: "auto", background: "rgba(255,255,255,.97)", color: "#0b1b2e", fontWeight: 400, width: 360, maxWidth: "100%" }}>
          {w.map((x) => {
            const tx2 = text(x);
            return (
              <div key={x.id} style={{ borderLeft: `5px solid ${FARBE[x.stufe]}`, paddingLeft: 8, marginBottom: 8 }}>
                <strong>{tx(STUFE[x.stufe])}: {tx2?.titel || x.ereignis}</strong>
                <div style={{ color: "#5b7491" }}>
                  {(tx2?.gebiete?.length ? tx2.gebiete : x.gebiete).join(", ")}
                  {x.bis ? ` · ${tx("warn.bis", { zeit: zeit(x.bis, sprache) })}` : ""}
                </div>
                {tx2?.text && <div>{tx2.text}</div>}
                {tx2?.anweisung && <div style={{ color: "#5b7491" }}>{tx2.anweisung}</div>}
              </div>
            );
          })}
          <div style={{ color: "#5b7491", fontSize: 11 }}>{sprache === "is" ? "" : `${tx("warn.sprache")} · `}<Links tx={tx} /></div>
        </div>
      )}
    </div>
  );
}
