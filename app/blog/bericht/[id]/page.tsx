// Tourenbericht aus einem Event-Text (Schreckhornhütte, Blümlisalphütte, Lobhorn-Saga) im Blog-Stil.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "../../../supabase";
import { BERICHTE_AUS_EVENTS, ersteUrl, klein, textZuHtml } from "../../../lib/inhalt";

export const revalidate = 300;

type Zeile = { id: number; titel: string; datum: string; wochentag: string | null; ort: string | null; details: string | null; bild_url: string | null; bilder: unknown; hikeandfly_id: number | null };

async function lade(id: string): Promise<Zeile | null> {
  const nr = Number(id);
  if (!BERICHTE_AUS_EVENTS.includes(nr)) return null;
  const { data } = await supabase.from("termine").select("id,titel,datum,wochentag,ort,details,bild_url,bilder,hikeandfly_id").eq("id", nr).eq("aktiv", true).maybeSingle();
  return (data as Zeile | null) ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const z = await lade(id).catch(() => null);
  return { title: z ? z.titel.trim() : "Bericht" };
}

export default async function BerichtSeite({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const z = await lade(id).catch(() => null);
  if (!z) notFound();
  const bild = klein(z.bild_url || ersteUrl(z.bilder), 1400);
  const bilder = (Array.isArray(z.bilder) ? z.bilder : []).filter((u): u is string => typeof u === "string" && /^https?:/.test(u) && !/\/video\/upload\/|\.(mov|mp4|webm)(\?|$)/i.test(u));
  return (
    <main className="vf-band vf-band-dunkel" style={{ minHeight: "70vh" }}>
      <article style={{ maxWidth: 780, margin: "0 auto" }}>
        <Link href="/blog" className="vf-link">← Alle Beiträge</Link>
        <p className="vf-ueber" style={{ marginTop: 22 }}>{[z.wochentag, z.datum].filter(Boolean).join(", ")}{z.ort ? ` · ${z.ort}` : ""}</p>
        <h1 className="vf-h2" style={{ marginBottom: 22 }}>{z.titel.trim()}</h1>
        {bild && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={bild} alt="" style={{ width: "100%", borderRadius: 16, marginBottom: 24, display: "block" }} />
        )}
        <div className="vf-text" dangerouslySetInnerHTML={{ __html: textZuHtml(z.details ?? "") }} />
        {bilder.slice(1).map((u) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={u} src={klein(u, 1200) ?? u} alt="" loading="lazy" style={{ width: "100%", borderRadius: 14, marginTop: 14, display: "block" }} />
        ))}
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 34 }}>
          {z.hikeandfly_id && <Link href="/hikeandfly" className="vf-knopf vf-knopf-hell">🥾 Zur Tour</Link>}
          <Link href="/termine" className="vf-knopf vf-knopf-hell">📅 Events</Link>
        </div>
      </article>
    </main>
  );
}
