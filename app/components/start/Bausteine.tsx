import Link from "next/link";
import type { ReactNode } from "react";

export function Sektion({ id, klasse = "vf-band-dunkel", ueber, titel, lead, link, children }: { id?: string; klasse?: string; ueber: string; titel: string; lead?: string; link?: { href: string; text: string }; children: ReactNode }) {
  return (
    <section id={id} className={`vf-band ${klasse}`} aria-labelledby={id ? `${id}-titel` : undefined} style={{ scrollMarginTop: 60 }}>
      <div className="vf-inner">
        <div className="vf-kopf">
          <div>
            <p className="vf-ueber">{ueber}</p>
            <h2 className="vf-h2" id={id ? `${id}-titel` : undefined}>{titel}</h2>
            {lead && <p className="vf-lead">{lead}</p>}
          </div>
          {link && (
            <Link href={link.href} className="vf-knopf vf-knopf-hell">
              {link.text} →
            </Link>
          )}
        </div>
        {children}
      </div>
    </section>
  );
}

export function KartenBild({ url, symbol }: { url: string | null; symbol: string }) {
  if (!url) {
    return (
      <div className="vf-karte-bild vf-platzhalter" aria-hidden="true">
        {symbol}
      </div>
    );
  }
  return <div className="vf-karte-bild" role="img" aria-label="" style={{ backgroundImage: `url("${url}")` }} />;
}
