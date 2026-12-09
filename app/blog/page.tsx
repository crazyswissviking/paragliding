import type { Metadata } from "next";
import Link from "next/link";
import { KartenBild } from "../components/start/Bausteine";
import { klein, ladeBerichte } from "../lib/inhalt";

export const metadata: Metadata = { title: "Blog", description: "Berichte und Erlebnisse: Hike & Fly, SAC-Hütten und Geschichten aus der Luft." };
export const revalidate = 300;

export default async function BlogSeite() {
  const berichte = await ladeBerichte(60);
  return (
    <main className="vf-band vf-band-dunkel" style={{ minHeight: "70vh" }}>
      <div className="vf-inner">
        <div className="vf-kopf">
          <div>
            <p className="vf-ueber">Blog</p>
            <h1 className="vf-h2">Berichte &amp; Erlebnisse</h1>
            <p className="vf-lead">Touren, Hütten und Geschichten aus der Luft.</p>
          </div>
        </div>
        {berichte.length === 0 ? (
          <div className="vf-leer">Noch keine Beiträge.</div>
        ) : (
          <div className="vf-raster">
            {berichte.map((b) => (
              <Link key={`${b.quelle}-${b.id}`} href={b.href} className="vf-karte">
                <KartenBild url={klein(b.bild, 640)} symbol="📖" />
                <div className="vf-karte-text">
                  {b.zeit > 0 && <p className="vf-karte-meta">{new Date(b.zeit).toLocaleDateString("de-CH", { timeZone: "UTC" })}</p>}
                  <h2 className="vf-karte-titel">{b.titel}</h2>
                  {b.teaser && <p className="vf-karte-meta">{b.teaser}</p>}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
