import type { Abschnitt, Sondierung, Stufe, Textprodukt, Zahl } from "./typen";

const ENTITAETEN: Record<string, string> = {
  auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", nbsp: " ", amp: "&", quot: '"', lt: "<", gt: ">", apos: "'",
  deg: "°", ndash: "–", mdash: "—", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", laquo: "«", raquo: "»", hellip: "…", shy: "",
};

export function entitaeten(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITAETEN[e] ?? m;
  });
}

type Block = { art: "h" | "p"; stufe: number; text: string };

export function bloecke(html: string): Block[] {
  const out: Block[] = [];
  const re = /<(h[1-6]|p)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const text = entitaeten(m[2].replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
    if (!text) continue;
    out.push(m[1][0].toLowerCase() === "h" ? { art: "h", stufe: Number(m[1][1]), text } : { art: "p", stufe: 0, text });
  }
  return out;
}

// XHTML-Textprodukt (<h3> Titel, <h4> Tag, <p> Absätze) → Struktur
export function parseTextprodukt(html: string): Textprodukt {
  let titel: string | null = null;
  let aktualisiert: string | null = null;
  const abschnitte: Abschnitt[] = [];
  let aktuell: Abschnitt | null = null;
  for (const b of bloecke(html)) {
    if (b.art === "h") {
      if (b.stufe <= 3 && titel === null && abschnitte.length === 0) {
        titel = b.text;
        continue;
      }
      aktuell = { titel: b.text, absaetze: [] };
      abschnitte.push(aktuell);
      continue;
    }
    const a = /^Aktualisiert am\s+(.*)$/i.exec(b.text);
    if (a) {
      aktualisiert = a[1].replace(/,?\s*Uhr$/i, "").trim() + " Uhr";
      continue;
    }
    if (!aktuell) {
      aktuell = { titel: null, absaetze: [] };
      abschnitte.push(aktuell);
    }
    aktuell.absaetze.push(b.text);
  }
  return { titel, aktualisiert, abschnitte: abschnitte.filter((a) => a.absaetze.length > 0) };
}

const FEHLT_T = 9999;
const FEHLT_W = 999;

// Decodierte Sondierung (Textdatei von MeteoSchweiz):
//   PAYERNE (06610) - BUFR / 29-11-2026  00Z / Tabelle: Pressure Height Temp Dewpt W-dir W-speed[kt]; fehlende Werte 9999.9 bzw. 999
export function parseSondierung(text: string): Sondierung | null {
  const zeilen = text.split(/\r?\n/);
  const station = (zeilen.find((z) => z.trim() !== "") ?? "").replace(/\s*-\s*BUFR.*$/i, "").trim();
  const d = /(\d{2})-(\d{2})-(\d{4})\s+(\d{2})Z/.exec(text);
  if (!d) return null;
  const zeit = `${d[3]}-${d[2]}-${d[1]}T${d[4]}:00:00.000Z`;
  const stufen: Stufe[] = [];
  const re = /^\s*(\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*$/;
  for (const z of zeilen) {
    const m = re.exec(z);
    if (!m) continue;
    const p = Number(m[1]);
    const h = Number(m[2]);
    const t = Number(m[3]);
    const td = Number(m[4]);
    const dir = Number(m[5]);
    const kt = Number(m[6]);
    const tOk: Zahl = t < FEHLT_T ? t : null;
    // Stufe ohne Temperatur (z. B. 1000 hPa unter dem Boden) hat keinen Nutzen
    if (tOk == null || !(p > 0) || !Number.isFinite(h)) continue;
    stufen.push({ p, h, t: tOk, td: td < FEHLT_T ? td : null, dir: dir < FEHLT_W && dir >= 0 ? dir : null, kt: kt < FEHLT_W && kt >= 0 ? kt : null });
  }
  if (stufen.length < 5) return null;
  return { station, zeit, stufen, pdfUrl: null };
}
