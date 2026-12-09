// Inhalte aus Supabase für die Startseite und Unterseiten (läuft auf dem Server, Fehler führen zu leeren Listen).
import sanitizeHtml from "sanitize-html";
import { supabase } from "../supabase";

export type Tour = {
  id: number;
  titel: string;
  schwierigkeit: string | null;
  strecke_km: number | null;
  hoehenmeter: number | null;
  startpunkt: string | null;
  ziel: string | null;
  bild_url: string | null;
  startplatz_hoehe: number | null;
};

export type Event = {
  id: number;
  titel: string;
  datum: string;
  wochentag: string | null;
  ort: string | null;
  kategorie: string | null;
  abgesagt: boolean;
  bild_url: string | null;
  zeit: number; // Zeitstempel (Mitternacht) des Datums
  vorbei: boolean;
};

export type Bericht = {
  quelle: "blog" | "event";
  id: number;
  titel: string;
  teaser: string;
  bild: string | null;
  href: string;
  zeit: number;
};

/** Events, deren Text als Tourenbericht im Blog erscheint (Schreckhornhütte, Blümlisalphütte, Lobhorn-Saga). */
export const BERICHTE_AUS_EVENTS = [8, 10, 19];

const MS_TAG = 86_400_000;

export function parseDatum(s: string | null | undefined): number {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec((s ?? "").trim());
  return m ? Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : 0;
}

const heuteUtc = () => {
  const j = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Zurich" }).slice(0, 10).split("-").map(Number);
  return Date.UTC(j[0], j[1] - 1, j[2]);
};

const klartext = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[*_#>`]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const kuerzen = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, "") + " …");

export function ersteUrl(v: unknown): string | null {
  if (typeof v === "string" && v.startsWith("http")) return v;
  if (Array.isArray(v)) {
    const u = v.find((x): x is string => typeof x === "string" && x.startsWith("http") && !/\/video\/upload\/|\.(mov|mp4|webm)(\?|$)/i.test(x));
    return u ?? null;
  }
  return null;
}

/** Cloudinary liefert kleinere Bilder, wenn man die Grösse in die URL schreibt. */
export function klein(url: string | null | undefined, breite: number): string | null {
  if (!url) return null;
  return url.includes("res.cloudinary.com") && url.includes("/image/upload/") ? url.replace("/image/upload/", `/image/upload/c_fill,w_${breite},q_auto,f_auto/`) : url;
}

export async function ladeTouren(max = 6): Promise<Tour[]> {
  try {
    const { data, error } = await supabase
      .from("hikeandfly")
      .select("id,titel,schwierigkeit,strecke_km,hoehenmeter,startpunkt,ziel,bild_url,startplatz_hoehe")
      .eq("aktiv", true)
      .order("erstellt_am", { ascending: false })
      .limit(max);
    if (error) throw error;
    return (data as Tour[]) ?? [];
  } catch (e) {
    console.error("Touren:", e instanceof Error ? e.message : e);
    return [];
  }
}

export async function ladeEvents(): Promise<Event[]> {
  try {
    const { data, error } = await supabase.from("termine").select("id,titel,datum,wochentag,ort,kategorie,abgesagt,bild_url,bilder").eq("aktiv", true);
    if (error) throw error;
    const heute = heuteUtc();
    return ((data as (Event & { bilder?: unknown })[]) ?? [])
      .map((t) => {
        const zeit = parseDatum(t.datum);
        return { ...t, bild_url: t.bild_url || ersteUrl(t.bilder), zeit, vorbei: zeit < heute };
      })
      .filter((t) => t.zeit > 0)
      .sort((a, b) => a.zeit - b.zeit);
  } catch (e) {
    console.error("Events:", e instanceof Error ? e.message : e);
    return [];
  }
}

export async function ladeBerichte(max = 12): Promise<Bericht[]> {
  const out: Bericht[] = [];
  try {
    const { data } = await supabase.from("blog").select("id,titel,teaser,thumbnail_url,bilder,medien,erstellt_am").eq("aktiv", true).order("erstellt_am", { ascending: false });
    for (const b of (data as { id: number; titel: string; teaser: string | null; thumbnail_url: string | null; bilder: unknown; medien: unknown; erstellt_am: string }[]) ?? []) {
      out.push({ quelle: "blog", id: b.id, titel: b.titel.trim(), teaser: kuerzen(klartext(b.teaser ?? ""), 170), bild: b.thumbnail_url || ersteUrl(b.bilder) || ersteUrl(b.medien), href: `/blog/${b.id}`, zeit: Date.parse(b.erstellt_am) || 0 });
    }
  } catch (e) {
    console.error("Blog:", e instanceof Error ? e.message : e);
  }
  try {
    const { data } = await supabase.from("termine").select("id,titel,datum,details,bild_url,bilder").in("id", BERICHTE_AUS_EVENTS).eq("aktiv", true);
    for (const t of (data as { id: number; titel: string; datum: string; details: string | null; bild_url: string | null; bilder: unknown }[]) ?? []) {
      out.push({ quelle: "event", id: t.id, titel: t.titel.trim(), teaser: kuerzen(klartext(t.details ?? ""), 170), bild: t.bild_url || ersteUrl(t.bilder), href: `/blog/bericht/${t.id}`, zeit: parseDatum(t.datum) });
    }
  } catch (e) {
    console.error("Berichte:", e instanceof Error ? e.message : e);
  }
  return out.sort((a, b) => b.zeit - a.zeit).slice(0, max);
}

/** Text aus dem Editor (HTML) oder Klartext mit Zeilenumbrüchen → sauberes HTML. */
export function textZuHtml(text: string): string {
  const istHtml = /<\/?[a-z][^>]*>/i.test(text);
  const roh = istHtml
    ? text
    : text
        .split(/\n{2,}/)
        .map((a) => `<p>${a.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br/>")}</p>`)
        .join("");
  return sanitizeHtml(roh, {
    allowedTags: ["p", "br", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li", "h2", "h3", "h4", "blockquote", "a", "img", "hr"],
    allowedAttributes: { a: ["href", "target", "rel"], img: ["src", "alt"] },
    allowedSchemes: ["http", "https", "mailto"],
    transformTags: { a: sanitizeHtml.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer" }) },
  });
}

export const tageBis = (zeit: number) => Math.round((zeit - heuteUtc()) / MS_TAG);
