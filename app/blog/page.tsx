import type { Metadata } from "next";
import Link from "next/link";
import { KartenBild } from "../components/start/Bausteine";
import { klein, ladeBerichte } from "../lib/inhalt";
import { holeT } from "../lib/i18n/server";
import { FORMAT_LOCALE } from "../lib/i18n/sprachen";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await holeT();
  return { title: t("blog.seitentitel"), description: t("blog.beschreibung") };
}

export default async function BlogSeite() {
  const { sprache, t } = await holeT();
  const berichte = await ladeBerichte(60);
  return (
    <main className="vf-band vf-band-dunkel" style={{ minHeight: "70vh" }}>
      <div className="vf-inner">
        <div className="vf-kopf">
          <div>
            <p className="vf-ueber">{t("home.blog.ueber")}</p>
            <h1 className="vf-h2">{t("home.blog.titel")}</h1>
            <p className="vf-lead">{t("home.blog.lead")}</p>
          </div>
        </div>
        {berichte.length === 0 ? (
          <div className="vf-leer">{t("home.blog.leer")}</div>
        ) : (
          <div className="vf-raster">
            {berichte.map((b) => (
              <Link key={`${b.quelle}-${b.id}`} href={b.href} className="vf-karte">
                <KartenBild url={klein(b.bild, 640)} symbol="📖" />
                <div className="vf-karte-text">
                  {b.zeit > 0 && <p className="vf-karte-meta">{new Date(b.zeit).toLocaleDateString(FORMAT_LOCALE[sprache], { timeZone: "UTC" })}</p>}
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
