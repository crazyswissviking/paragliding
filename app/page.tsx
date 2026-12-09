// Startseite: Hero-Video, darunter Sektionen über die ganze Breite mit Karten (Hike & Fly, Meteo, Island, Events, Blog).
import Link from "next/link";
import Hero from "./components/Hero";
import { KartenBild, Sektion } from "./components/start/Bausteine";
import NewsListe, { type NewsEintrag } from "./components/start/NewsListe";
import { ersteUrl, klein, ladeBerichte, ladeEvents, ladeTouren, textZuHtml } from "./lib/inhalt";
import { supabase } from "./supabase";

export const revalidate = 300; // Inhalte alle 5 Minuten neu laden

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

const METEO = [
  { symbol: "🌤", titel: "Flugwetter", text: "Wind, Böen und Thermik an den Startplätzen, Meteogramm und Föhn/Bise-Analyse." },
  { symbol: "🧭", titel: "Windkarte", text: "Alle Messnetze der Schweiz auf einer Karte – mit Druck, Temperatur und Windpfeilen." },
  { symbol: "🌫", titel: "Nebel-Vorschau", text: "Nebelgrenze, Querschnitt Thunersee und Ampel für Thun, Interlaken und Simmental." },
  { symbol: "📈", titel: "Emagramm & Lage", text: "Radiosonde Payerne, Druckkarte und Lagebericht von MeteoSchweiz – verständlich erklärt." },
];

const ISLAND = [
  { symbol: "🥾", titel: "Hike", text: "Zu Fuss durch Lavafelder, Gletscher und heisse Täler." },
  { symbol: "🪂", titel: "Fly", text: "Fliegen über Vulkanen, Fjorden und Wasserfällen." },
  { symbol: "🌬", titel: "Meteo", text: "Flugwind-Karte, Stationen und Strassen-Webcams live." },
  { symbol: "🧳", titel: "Angebote", text: "Touren und Pakete – einfach anfragen." },
];

export default async function Startseite() {
  const [touren, events, berichte, news] = await Promise.all([ladeTouren(3), ladeEvents(), ladeBerichte(3), ladeNews()]);
  const kommende = events.filter((e) => !e.vorbei).slice(0, 3);
  const rueckblick = events.filter((e) => e.vorbei).slice(-3).reverse();
  const eventsZeigen = kommende.length ? kommende : rueckblick;

  return (
    <main>
      <Hero />
      <div id="inhalt" />

      <Sektion id="hikeandfly" klasse="vf-band-dunkel" ueber="Hike & Fly" titel="Aufsteigen, abheben, landen" lead="Von der Familienwanderung bis zur SAC-Hütte: Touren mit Startplatz, Landeplatz, Zeitangaben und GPS-Route." link={{ href: "/hikeandfly", text: "Alle Touren" }}>
        {touren.length === 0 ? (
          <div className="vf-leer">Die Touren werden gerade geladen. Schau gleich auf der <Link className="vf-link" href="/hikeandfly">Hike &amp; Fly-Seite</Link> vorbei.</div>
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

      <Sektion id="meteo" klasse="vf-band-panel" ueber="Meteo" titel="Das Wetter lesen, bevor du startest" lead="Unsere Wetterwerkzeuge für das Berner Oberland und die ganze Schweiz – alles an einem Ort." link={{ href: "/meteo", text: "Zum Meteo-Bereich" }}>
        <div className="vf-raster">
          {METEO.map((m) => (
            <Link key={m.titel} href="/meteo" className="vf-karte">
              <div className="vf-karte-text" style={{ padding: 22 }}>
                <div style={{ fontSize: 38 }} aria-hidden="true">{m.symbol}</div>
                <h3 className="vf-karte-titel">{m.titel}</h3>
                <p className="vf-karte-meta">{m.text}</p>
              </div>
            </Link>
          ))}
        </div>
      </Sektion>

      <section id="island" className="vf-band" style={{ background: "linear-gradient(135deg, #0e2a4a 0%, #13405f 55%, #1d5a6e 100%)", scrollMarginTop: 60 }} aria-labelledby="island-titel">
        <div className="vf-inner">
          <div className="vf-kopf">
            <div>
              <p className="vf-ueber">Island-Abenteuer</p>
              <h2 className="vf-h2" id="island-titel">Feuer, Eis und Wind</h2>
              <p className="vf-lead" style={{ color: "#bcd3e8" }}>Hiken und Fliegen im Land der Vulkane – mit eigener Flugwind-Karte, Stationen und Webcams in Echtzeit.</p>
            </div>
            <Link href="/island" className="vf-knopf">🌋 Island entdecken →</Link>
          </div>
          <div className="vf-raster">
            {ISLAND.map((i) => (
              <Link key={i.titel} href="/island" className="vf-karte" style={{ background: "rgba(6,16,30,0.5)" }}>
                <div className="vf-karte-text" style={{ padding: 22 }}>
                  <div style={{ fontSize: 36 }} aria-hidden="true">{i.symbol}</div>
                  <h3 className="vf-karte-titel">{i.titel}</h3>
                  <p className="vf-karte-meta">{i.text}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <Sektion id="events" klasse="vf-band-dunkel" ueber="Events" titel={kommende.length ? "Die nächsten Events" : "Events – Rückblick"} lead={kommende.length ? "Melde dich direkt an – Plätze sind begrenzt." : "Aktuell ist nichts Neues geplant. Hier die letzten Events."} link={{ href: "/termine", text: "Alle Events" }}>
        {eventsZeigen.length === 0 ? (
          <div className="vf-leer">Noch keine Events eingetragen.</div>
        ) : (
          <div className="vf-raster">
            {eventsZeigen.map((e) => (
              <Link key={e.id} href="/termine" className="vf-karte">
                <KartenBild url={klein(e.bild_url, 640)} symbol="📅" />
                <div className="vf-karte-text">
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <span className="vf-chip vf-chip-gold">{[e.wochentag, e.datum].filter(Boolean).join(", ")}</span>
                    {e.abgesagt && <span className="vf-chip" style={{ color: "#ff9a8a", borderColor: "rgba(255,154,138,.4)", background: "rgba(255,154,138,.12)" }}>abgesagt</span>}
                    {e.vorbei && !e.abgesagt && <span className="vf-chip">vorbei</span>}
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
        <Sektion id="news" klasse="vf-band-panel" ueber="News" titel="News & Gedanken">
          <NewsListe eintraege={news} />
        </Sektion>
      )}

      <Sektion id="blog" klasse="vf-band-hell" ueber="Blog" titel="Berichte & Erlebnisse" lead="Touren, Hütten und Geschichten aus der Luft." link={{ href: "/blog", text: "Alle Beiträge" }}>
        {berichte.length === 0 ? (
          <div className="vf-leer">Noch keine Beiträge.</div>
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
