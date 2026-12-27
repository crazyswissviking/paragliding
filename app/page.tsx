// Startseite: Hero-Video, darunter Sektionen über die ganze Breite mit Karten (Hike & Fly, Meteo, Island, Events, Blog).
import Link from "next/link";
import Hero from "./components/Hero";
import { KartenBild, Sektion } from "./components/start/Bausteine";
import NewsListe, { type NewsEintrag } from "./components/start/NewsListe";
import { ersteUrl, klein, ladeBerichte, ladeEvents, ladeTouren, textZuHtml } from "./lib/inhalt";
import { supabase } from "./supabase";
import { eigenesVideo, HERO_SCHLUESSEL } from "./lib/heroVideo";
import { holeT } from "./lib/i18n/server";
import type { TextSchluessel } from "./lib/i18n/uebersetzen";

async function ladeNews(): Promise<NewsEintrag[]> {
  try {
    const { data } = await supabase.from("news").select("id,titel,teaser,text,medien").eq("aktiv", true).order("erstellt_am", { ascending: false });
    return ((data as { id: number; titel: string; teaser: string | null; text: string | null; medien: unknown }[]) ?? []).map((n) => ({
      id: n.id,
      titel: n.titel,
      teaser: n.teaser,
      textHtml: textZuHtml(n.text ?? ""),
      bilder: (Array.isArray(n.medien) ? n.medien : []).filter((u): u is string => typeof u === "string" && /^https?:/.test(u) && !/\/video\/upload\/|\.(mov|mp4|webm)(\?|$)/i.test(u)).map((u) => klein(u, 1000) ?? u),
    }));
  } catch {
    return [];
  }
}

async function ladeHeroVideo() {
  try {
    const { data } = await supabase.from("einstellungen").select("wert").eq("schluessel", HERO_SCHLUESSEL).maybeSingle();
    return eigenesVideo(data?.wert as string | undefined);
  } catch {
    return null;
  }
}

const METEO: { symbol: string; titel: TextSchluessel; text: TextSchluessel }[] = [
  { symbol: "🌤", titel: "home.meteo.k1.titel", text: "home.meteo.k1.text" },
  { symbol: "🧭", titel: "home.meteo.k2.titel", text: "home.meteo.k2.text" },
  { symbol: "🌫", titel: "home.meteo.k3.titel", text: "home.meteo.k3.text" },
  { symbol: "📈", titel: "home.meteo.k4.titel", text: "home.meteo.k4.text" },
];

const ISLAND: { symbol: string; titel: TextSchluessel; text: TextSchluessel }[] = [
  { symbol: "🥾", titel: "home.island.k1.titel", text: "home.island.k1.text" },
  { symbol: "🪂", titel: "home.island.k2.titel", text: "home.island.k2.text" },
  { symbol: "🌬", titel: "home.island.k3.titel", text: "home.island.k3.text" },
  { symbol: "🧳", titel: "home.island.k4.titel", text: "home.island.k4.text" },
];

export default async function Startseite() {
  const { t } = await holeT();
  const [touren, events, berichte, news, video] = await Promise.all([ladeTouren(3), ladeEvents(), ladeBerichte(3), ladeNews(), ladeHeroVideo()]);
  const kommende = events.filter((e) => !e.vorbei).slice(0, 3);
  const rueckblick = events.filter((e) => e.vorbei).slice(-3).reverse();
  const eventsZeigen = kommende.length ? kommende : rueckblick;

  return (
    <main>
      <Hero eigenes={video} />
      <div id="inhalt" />

      <Sektion id="hikeandfly" klasse="vf-band-dunkel" ueber="Hike & Fly" titel={t("home.hike.titel")} lead={t("home.hike.lead")} link={{ href: "/hikeandfly", text: t("home.hike.link") }}>
        {touren.length === 0 ? (
          <div className="vf-leer">{t("home.hike.leer")} <Link className="vf-link" href="/hikeandfly">{t("home.hike.leerLink")}</Link></div>
        ) : (
          <div className="vf-raster">
            {touren.map((t) => (
              <Link key={t.id} href="/hikeandfly" className="vf-karte">
                <KartenBild url={klein(t.bild_url, 640)} symbol="🥾" />
                <div className="vf-karte-text">
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {t.schwierigkeit && <span className="vf-chip">{t.schwierigkeit}</span>}
                  </div>
                  <h3 className="vf-karte-titel">{t.titel.trim()}</h3>
                  <p className="vf-karte-meta">
                    {[t.startpunkt && t.ziel ? `${t.startpunkt} → ${t.ziel}` : null, t.strecke_km ? `${t.strecke_km} km` : null, t.hoehenmeter ? `${t.hoehenmeter} Hm` : null].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Sektion>

      <Sektion id="meteo" klasse="vf-band-panel" ueber={t("nav.meteo")} titel={t("home.meteo.titel")} lead={t("home.meteo.lead")} link={{ href: "/meteo", text: t("home.meteo.link") }}>
        <div className="vf-raster">
          {METEO.map((m) => (
            <Link key={m.titel} href="/meteo" className="vf-karte">
              <div className="vf-karte-text" style={{ padding: 22 }}>
                <div style={{ fontSize: 38 }} aria-hidden="true">{m.symbol}</div>
                <h3 className="vf-karte-titel">{t(m.titel)}</h3>
                <p className="vf-karte-meta">{t(m.text)}</p>
              </div>
            </Link>
          ))}
        </div>
      </Sektion>

      <section id="island" className="vf-band" style={{ background: "linear-gradient(135deg, #0e2a4a 0%, #13405f 55%, #1d5a6e 100%)", scrollMarginTop: 60 }} aria-labelledby="island-titel">
        <div className="vf-inner">
          <div className="vf-kopf">
            <div>
              <p className="vf-ueber">{t("home.island.ueber")}</p>
              <h2 className="vf-h2" id="island-titel">{t("home.island.titel")}</h2>
              <p className="vf-lead" style={{ color: "#bcd3e8" }}>{t("home.island.lead")}</p>
            </div>
            <Link href="/island" className="vf-knopf">{t("home.island.knopf")} →</Link>
          </div>
          <div className="vf-raster">
            {ISLAND.map((i) => (
              <Link key={i.titel} href="/island" className="vf-karte" style={{ background: "rgba(6,16,30,0.5)" }}>
                <div className="vf-karte-text" style={{ padding: 22 }}>
                  <div style={{ fontSize: 36 }} aria-hidden="true">{i.symbol}</div>
                  <h3 className="vf-karte-titel">{t(i.titel)}</h3>
                  <p className="vf-karte-meta">{t(i.text)}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <Sektion id="events" klasse="vf-band-dunkel" ueber={t("home.events.ueber")} titel={kommende.length ? t("home.events.titelKommend") : t("home.events.titelRueck")} lead={kommende.length ? t("home.events.leadKommend") : t("home.events.leadRueck")} link={{ href: "/termine", text: t("home.events.link") }}>
        {eventsZeigen.length === 0 ? (
          <div className="vf-leer">{t("home.events.leer")}</div>
        ) : (
          <div className="vf-raster">
            {eventsZeigen.map((e) => (
              <Link key={e.id} href="/termine" className="vf-karte">
                <KartenBild url={klein(e.bild_url, 640)} symbol="📅" />
                <div className="vf-karte-text">
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <span className="vf-chip vf-chip-gold">{[e.wochentag, e.datum].filter(Boolean).join(", ")}</span>
                    {e.abgesagt && <span className="vf-chip" style={{ color: "#ff9a8a", borderColor: "rgba(255,154,138,.4)", background: "rgba(255,154,138,.12)" }}>{t("home.events.abgesagt")}</span>}
                    {e.vorbei && !e.abgesagt && <span className="vf-chip">{t("home.events.vorbei")}</span>}
                  </div>
                  <h3 className="vf-karte-titel">{e.titel.trim()}</h3>
                  {e.ort && <p className="vf-karte-meta">📍 {e.ort}</p>}
                </div>
              </Link>
            ))}
          </div>
        )}
      </Sektion>

      {news.length > 0 && (
        <Sektion id="news" klasse="vf-band-panel" ueber={t("home.news.ueber")} titel={t("home.news.titel")}>
          <NewsListe eintraege={news} />
        </Sektion>
      )}

      <Sektion id="blog" klasse="vf-band-hell" ueber={t("home.blog.ueber")} titel={t("home.blog.titel")} lead={t("home.blog.lead")} link={{ href: "/blog", text: t("home.blog.link") }}>
        {berichte.length === 0 ? (
          <div className="vf-leer">{t("home.blog.leer")}</div>
        ) : (
          <div className="vf-raster">
            {berichte.map((b) => (
              <Link key={`${b.quelle}-${b.id}`} href={b.href} className="vf-karte">
                <KartenBild url={klein(b.bild ?? ersteUrl(null), 640)} symbol="📖" />
                <div className="vf-karte-text">
                  <h3 className="vf-karte-titel">{b.titel}</h3>
                  {b.teaser && <p className="vf-karte-meta" style={{ display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{b.teaser}</p>}
                </div>
              </Link>
            ))}
          </div>
        )}
      </Sektion>
    </main>
  );
}
