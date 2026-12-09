import type { Metadata } from "next";
import Link from "next/link";
import AnfrageFormular from "../components/island/AnfrageFormular";
import IslandKarteLaden from "../components/island/IslandKarteLaden";
import { KartenBild } from "../components/start/Bausteine";
import { klein } from "../lib/inhalt";
import { ISLAND_TEXTE as T, QUELLEN, ladeAngebote } from "../lib/island/inhalt";

export const metadata: Metadata = {
  title: "Island-Abenteuer",
  description: "Hike & Fly in Island: Touren, Flugwind-Karte mit Windprognose, Wetterstationen und Webcams, Angebote und Anfrage.",
};
export const revalidate = 300;

const SYMBOL: Record<string, string> = { hike: "🥾", fly: "🪂", kombi: "🌋" };

function Block({ id, ueber, titel, text, punkte, klasse }: { id: string; ueber: string; titel: string; text: string; punkte: string[]; klasse: string }) {
  return (
    <section id={id} className={`vf-band ${klasse}`} aria-labelledby={`${id}-t`} style={{ scrollMarginTop: 60 }}>
      <div className="vf-inner" style={{ display: "grid", gap: 28, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", alignItems: "start" }}>
        <div>
          <p className="vf-ueber">{ueber}</p>
          <h2 className="vf-h2" id={`${id}-t`}>{titel}</h2>
          <p className="vf-lead" style={{ maxWidth: 560 }}>{text}</p>
        </div>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 12 }}>
          {punkte.map((p) => (
            <li key={p} className="vf-karte" style={{ padding: "16px 18px", flexDirection: "row", gap: 12, alignItems: "center", fontWeight: 600 }}>
              <span aria-hidden="true" style={{ color: "#e3a72f" }}>◆</span>
              {p}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default async function IslandSeite() {
  const angebote = await ladeAngebote();
  return (
    <main>
      <section style={{ position: "relative", overflow: "hidden", background: "linear-gradient(135deg, #0e2a4a 0%, #13405f 55%, #1d5a6e 100%)", padding: "110px 20px 70px" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/vikingfly-logo.webp" alt="" aria-hidden="true" style={{ position: "absolute", right: "-6%", top: "50%", transform: "translateY(-50%)", width: "min(560px, 70vw)", opacity: 0.22, pointerEvents: "none" }} />
        <div className="vf-inner" style={{ position: "relative" }}>
          <p className="vf-ueber">Island-Abenteuer</p>
          <h1 className="vf-h2" style={{ fontSize: "clamp(36px, 7vw, 64px)", maxWidth: 800 }}>Hike, Fly und Wind im Land von Feuer und Eis</h1>
          <p className="vf-lead" style={{ color: "#c6d9ec", fontSize: 18 }}>{T.lead}</p>
          <nav aria-label="Auf dieser Seite" style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 26 }}>
            {[["#hike", "🥾 Hike"], ["#fly", "🪂 Fly"], ["#meteo", "🌬 Meteo"], ["#angebote", "🧳 Angebote"], ["#anfrage", "✉️ Anfrage"]].map(([h, n]) => (
              <a key={h} href={h} className="vf-knopf vf-knopf-hell">{n}</a>
            ))}
          </nav>
        </div>
      </section>

      <Block id="hike" ueber="Hike" titel={T.hike.titel} text={T.hike.text} punkte={T.hike.punkte} klasse="vf-band-dunkel" />
      <Block id="fly" ueber="Fly" titel={T.fly.titel} text={T.fly.text} punkte={T.fly.punkte} klasse="vf-band-panel" />

      <section id="meteo" className="vf-band vf-band-dunkel" aria-labelledby="meteo-t" style={{ scrollMarginTop: 60 }}>
        <div className="vf-inner">
          <div className="vf-kopf">
            <div>
              <p className="vf-ueber">Meteo</p>
              <h2 className="vf-h2" id="meteo-t">{T.meteo.titel}</h2>
              <p className="vf-lead">{T.meteo.text}</p>
            </div>
          </div>
          <IslandKarteLaden />
          <ul style={{ listStyle: "none", margin: "20px 0 0", padding: 0, display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
            {QUELLEN.map((q) => (
              <li key={q.href}>
                <a href={q.href} target="_blank" rel="noopener noreferrer" className="vf-karte" style={{ padding: "14px 16px", textDecoration: "none" }}>
                  <strong style={{ color: "#6cb8ff" }}>{q.name} ↗</strong>
                  <span className="vf-karte-meta">{q.text}</span>
                </a>
              </li>
            ))}
          </ul>
          <p className="vf-karte-meta" style={{ marginTop: 14 }}>
            Hinweis: Windprognose und Stationswerte ersetzen keine eigene Beurteilung vor Ort. Geflogen wird nur bei passenden Bedingungen.
          </p>
        </div>
      </section>

      <section id="angebote" className="vf-band vf-band-panel" aria-labelledby="angebote-t" style={{ scrollMarginTop: 60 }}>
        <div className="vf-inner">
          <div className="vf-kopf">
            <div>
              <p className="vf-ueber">Angebote</p>
              <h2 className="vf-h2" id="angebote-t">{T.angebote.titel}</h2>
              <p className="vf-lead">{T.angebote.text}</p>
            </div>
            <a href="#anfrage" className="vf-knopf">Anfrage senden →</a>
          </div>
          {angebote.length === 0 ? (
            <div className="vf-leer">Die Angebote werden gerade zusammengestellt. Schick uns einfach eine <a className="vf-link" href="#anfrage">Anfrage</a> – wir planen deine Tour gemeinsam.</div>
          ) : (
            <div className="vf-raster">
              {angebote.map((a) => (
                <article key={a.id} className="vf-karte">
                  <KartenBild url={klein(a.bild_url, 640)} symbol={SYMBOL[(a.kategorie ?? "").toLowerCase()] ?? "🌋"} />
                  <div className="vf-karte-text">
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {a.kategorie && <span className="vf-chip">{a.kategorie}</span>}
                      {a.dauer && <span className="vf-chip">{a.dauer}</span>}
                    </div>
                    <h3 className="vf-karte-titel">{a.titel}</h3>
                    {a.beschreibung && <p className="vf-karte-meta" style={{ whiteSpace: "pre-line" }}>{a.beschreibung}</p>}
                    <div style={{ marginTop: "auto", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, paddingTop: 8 }}>
                      <strong style={{ color: "#e3a72f" }}>{a.preis}</strong>
                      <Link href="#anfrage" className="vf-link">Anfragen →</Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <section id="anfrage" className="vf-band vf-band-dunkel" aria-labelledby="anfrage-t" style={{ scrollMarginTop: 60 }}>
        <div className="vf-inner" style={{ maxWidth: 820 }}>
          <p className="vf-ueber">Anfrage</p>
          <h2 className="vf-h2" id="anfrage-t" style={{ marginBottom: 10 }}>Dein Island-Abenteuer anfragen</h2>
          <p className="vf-lead" style={{ marginBottom: 26 }}>Unverbindlich – wir melden uns mit einem Vorschlag.</p>
          <AnfrageFormular angebote={angebote.map((a) => ({ id: a.id, titel: a.titel }))} />
        </div>
      </section>
    </main>
  );
}
