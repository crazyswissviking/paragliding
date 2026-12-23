import type { Metadata } from "next";
import Link from "next/link";
import AnfrageFormular from "../components/island/AnfrageFormular";
import IslandKarteLaden from "../components/island/IslandKarteLaden";
import { KartenBild } from "../components/start/Bausteine";
import { klein } from "../lib/inhalt";
import { QUELLEN, ladeAngebote } from "../lib/island/inhalt";
import { holeT } from "../lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await holeT();
  return { title: t("island.seitentitel"), description: t("island.beschreibung") };
}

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
  const { t } = await holeT();
  const angebote = await ladeAngebote();
  return (
    <main>
      <section style={{ position: "relative", overflow: "hidden", background: "linear-gradient(135deg, #0e2a4a 0%, #13405f 55%, #1d5a6e 100%)", padding: "110px 20px 70px" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/vikingfly-logo.webp" alt="" aria-hidden="true" style={{ position: "absolute", right: "-6%", top: "50%", transform: "translateY(-50%)", width: "min(560px, 70vw)", opacity: 0.22, pointerEvents: "none" }} />
        <div className="vf-inner" style={{ position: "relative" }}>
          <p className="vf-ueber">{t("island.ueber")}</p>
          <h1 className="vf-h2" style={{ fontSize: "clamp(36px, 7vw, 64px)", maxWidth: 800 }}>{t("island.titel")}</h1>
          <p className="vf-lead" style={{ color: "#c6d9ec", fontSize: 18 }}>{t("island.lead")}</p>
          <nav aria-label={t("island.aufDieserSeite")} style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 26 }}>
            {([["#hike", "island.nav.hike"], ["#fly", "island.nav.fly"], ["#meteo", "island.nav.meteo"], ["#angebote", "island.nav.angebote"], ["#anfrage", "island.nav.anfrage"]] as const).map(([h, n]) => (
              <a key={h} href={h} className="vf-knopf vf-knopf-hell">{t(n)}</a>
            ))}
          </nav>
        </div>
      </section>

      <Block id="hike" ueber={t("island.hike.ueber")} titel={t("island.hike.titel")} text={t("island.hike.text")} punkte={[t("island.hike.p1"), t("island.hike.p2"), t("island.hike.p3")]} klasse="vf-band-dunkel" />
      <Block id="fly" ueber={t("island.fly.ueber")} titel={t("island.fly.titel")} text={t("island.fly.text")} punkte={[t("island.fly.p1"), t("island.fly.p2"), t("island.fly.p3")]} klasse="vf-band-panel" />

      <section id="meteo" className="vf-band vf-band-dunkel" aria-labelledby="meteo-t" style={{ scrollMarginTop: 60 }}>
        <div className="vf-inner">
          <div className="vf-kopf">
            <div>
              <p className="vf-ueber">{t("island.meteo.ueber")}</p>
              <h2 className="vf-h2" id="meteo-t">{t("island.meteo.titel")}</h2>
              <p className="vf-lead">{t("island.meteo.text")}</p>
            </div>
          </div>
          <IslandKarteLaden />
          <ul style={{ listStyle: "none", margin: "20px 0 0", padding: 0, display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
            {QUELLEN.map((q) => (
              <li key={q.href}>
                <a href={q.href} target="_blank" rel="noopener noreferrer" className="vf-karte" style={{ padding: "14px 16px", textDecoration: "none" }}>
                  <strong style={{ color: "#6cb8ff" }}>{q.name} ↗</strong>
                  <span className="vf-karte-meta">{t(q.text)}</span>
                </a>
              </li>
            ))}
          </ul>
          <p className="vf-karte-meta" style={{ marginTop: 14 }}>
            {t("island.hinweis")}
          </p>
        </div>
      </section>

      <section id="angebote" className="vf-band vf-band-panel" aria-labelledby="angebote-t" style={{ scrollMarginTop: 60 }}>
        <div className="vf-inner">
          <div className="vf-kopf">
            <div>
              <p className="vf-ueber">{t("island.angebote.ueber")}</p>
              <h2 className="vf-h2" id="angebote-t">{t("island.angebote.titel")}</h2>
              <p className="vf-lead">{t("island.angebote.text")}</p>
            </div>
            <a href="#anfrage" className="vf-knopf">{t("island.angebote.senden")} →</a>
          </div>
          {angebote.length === 0 ? (
            <div className="vf-leer">{t("island.angebote.leer")} <a className="vf-link" href="#anfrage">{t("island.angebote.leerLink")}</a> {t("island.angebote.leerEnde")}</div>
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
                      <Link href="#anfrage" className="vf-link">{t("island.angebote.anfragen")} →</Link>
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
          <p className="vf-ueber">{t("island.anfrage.ueber")}</p>
          <h2 className="vf-h2" id="anfrage-t" style={{ marginBottom: 10 }}>{t("island.anfrage.titel")}</h2>
          <p className="vf-lead" style={{ marginBottom: 26 }}>{t("island.anfrage.lead")}</p>
          <AnfrageFormular angebote={angebote.map((a) => ({ id: a.id, titel: a.titel }))} />
        </div>
      </section>
    </main>
  );
}
