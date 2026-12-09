"use client";
import { useState } from "react";

export type NewsEintrag = { id: number; titel: string; teaser: string | null; textHtml: string; bilder: string[] };

function Eintrag({ n }: { n: NewsEintrag }) {
  const [offen, setOffen] = useState(false);
  return (
    <article style={{ border: "1px solid rgba(227,167,47,0.35)", borderRadius: 16, background: "rgba(227,167,47,0.07)", overflow: "hidden" }}>
      <button
        type="button"
        onClick={() => setOffen((v) => !v)}
        aria-expanded={offen}
        style={{ all: "unset", boxSizing: "border-box", display: "block", width: "100%", cursor: "pointer", padding: "16px 18px" }}
      >
        <span style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
          <span style={{ fontSize: 18, fontWeight: 700, color: "#fff" }}>{n.titel}</span>
          <span aria-hidden="true" style={{ fontSize: 24, color: "#e3a72f", transform: offen ? "rotate(45deg)" : "none", transition: "transform .2s", lineHeight: 1 }}>+</span>
        </span>
        {!offen && n.teaser && <span style={{ display: "block", marginTop: 6, fontSize: 14, color: "#9db2cc", lineHeight: 1.55 }}>{n.teaser}</span>}
      </button>
      {offen && (
        <div style={{ padding: "0 18px 18px" }}>
          <div className="vf-text" dangerouslySetInnerHTML={{ __html: n.textHtml }} />
          {n.bilder.map((u) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={u} src={u} alt="" loading="lazy" style={{ width: "100%", borderRadius: 12, marginTop: 12, display: "block" }} />
          ))}
        </div>
      )}
    </article>
  );
}

export default function NewsListe({ eintraege }: { eintraege: NewsEintrag[] }) {
  return (
    <div style={{ display: "grid", gap: 14 }}>
      {eintraege.map((n) => (
        <Eintrag key={n.id} n={n} />
      ))}
    </div>
  );
}
