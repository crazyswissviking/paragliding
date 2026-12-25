// Warnungen der Veðurstofa Íslands im CAP-Format (Common Alerting Protocol), ohne Fremdbibliothek ausgewertet.
// Der Feed liefert entweder die CAP-Meldungen selbst oder (Atom) Verweise darauf; beides wird behandelt.

export type WarnTexte = { titel: string; text: string; anweisung: string; gebiete: string[] };
export type Warnung = {
  id: string;
  stufe: 1 | 2 | 3; // 1 gelb, 2 orange, 3 rot
  ereignis: string;
  ab: string | null; // ISO
  bis: string | null; // ISO
  gebiete: string[];
  polygone: [number, number][][]; // [Länge, Breite]
  texte: { en?: WarnTexte; is?: WarnTexte };
};

const entities: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };
// Manche Meldungen sind doppelt kodiert («TrÃ¶llaskaga»): dann ist der Text als Latin-1 gelesenes UTF-8 und wird zurückgewandelt
const repariere = (s: string) => {
  if (!/[ÃÂ][\u0080-\u00bf]/.test(s)) return s;
  try {
    const b = Uint8Array.from(s, (c) => { const n = c.charCodeAt(0); if (n > 255) throw new Error("kein Latin-1"); return n; });
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return s;
  }
};
const dekodiere = (s: string) =>
  repariere(s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(?:amp|lt|gt|quot|apos);/g, (m) => entities[m])
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .trim());

const bloecke = (xml: string, tag: string) => xml.match(new RegExp(`<(?:\\w+:)?${tag}(?:\\s[^>]*)?>[\\s\\S]*?</(?:\\w+:)?${tag}>`, "g")) ?? [];
const erstes = (xml: string, tag: string) => {
  const m = xml.match(new RegExp(`<(?:\\w+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${tag}>`));
  return m ? dekodiere(m[1]) : "";
};

/** Verweise auf CAP-Dokumente in einem Atom-/RSS-Feed (ohne den Feed selbst und ohne HTML-Seiten) */
export function capLinks(feed: string): string[] {
  const out = new Set<string>();
  for (const e of [...bloecke(feed, "entry"), ...bloecke(feed, "item")]) {
    for (const l of e.match(/<link\b[^>]*>/g) ?? []) {
      const href = l.match(/href="([^"]+)"/)?.[1];
      const art = l.match(/type="([^"]+)"/)?.[1] ?? "";
      if (href && !/html/i.test(art) && !/rel="self"/.test(l)) out.add(dekodiere(href));
    }
    const lnk = erstes(e, "link"); // RSS: <link>URL</link>
    if (/^https?:/.test(lnk)) out.add(lnk);
  }
  return [...out];
}

const stufeVon = (severity: string, parameter: string): 0 | 1 | 2 | 3 => {
  const p = parameter.toLowerCase();
  if (/\bred\b/.test(p)) return 3;
  if (/\borange\b/.test(p)) return 2;
  if (/\byellow\b/.test(p)) return 1;
  switch (severity.toLowerCase()) {
    case "extreme": return 3;
    case "severe": return 2;
    case "moderate": return 1;
    default: return 0; // «Minor» / unbekannt: grün, nicht anzeigen
  }
};

const polygon = (s: string): [number, number][] =>
  s.trim().split(/\s+/).map((p) => p.split(",").map(Number)).filter((p) => p.length >= 2 && p.every(Number.isFinite)).map(([la, lo]) => [lo, la] as [number, number]);

const iso = (s: string) => {
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
};

/** Wertet alle CAP-Meldungen in einem Text aus. Abgelaufene, widerrufene und Testmeldungen entfallen. */
export function parseCap(xml: string, jetzt = Date.now()): Warnung[] {
  const out: Warnung[] = [];
  for (const a of bloecke(xml, "alert")) {
    if (erstes(a, "status") && erstes(a, "status") !== "Actual") continue;
    if (/^cancel$/i.test(erstes(a, "msgType"))) continue;
    const id = erstes(a, "identifier") || String(out.length);
    const infos = bloecke(a, "info");
    let w: Warnung | null = null;
    for (const info of infos) {
      const lang = erstes(info, "language").toLowerCase().slice(0, 2);
      const kategorien = bloecke(info, "category").map((c) => dekodiere(c.replace(/<[^>]+>/g, "")));
      if (kategorien.length && !kategorien.some((k) => /met|geo|env|safety|other/i.test(k))) continue;
      const parameter = bloecke(info, "parameter").map((p) => `${erstes(p, "valueName")} ${erstes(p, "value")}`).join(" | ");
      const stufe = stufeVon(erstes(info, "severity"), parameter);
      const bis = iso(erstes(info, "expires"));
      if (!stufe || (bis && Date.parse(bis) < jetzt)) continue;
      const gebiete: string[] = [];
      const polygone: [number, number][][] = [];
      for (const ar of bloecke(info, "area")) {
        const n = erstes(ar, "areaDesc");
        if (n) gebiete.push(n);
        for (const p of bloecke(ar, "polygon")) {
          const pg = polygon(dekodiere(p.replace(/<[^>]+>/g, "")));
          if (pg.length >= 3) polygone.push(pg);
        }
      }
      const texte = {
        titel: erstes(info, "headline") || erstes(info, "event"),
        text: erstes(info, "description"),
        anweisung: erstes(info, "instruction"),
        gebiete,
      };
      if (!w) {
        w = {
          id, stufe, ereignis: erstes(info, "event"),
          ab: iso(erstes(info, "onset")) ?? iso(erstes(info, "effective")) ?? iso(erstes(a, "sent")),
          bis, gebiete, polygone, texte: {},
        };
      }
      if (lang === "is") w.texte.is = texte;
      else if (!w.texte.en) w.texte.en = texte; // «en» und alles Unbekannte
      if (gebiete.length > w.gebiete.length) w.gebiete = gebiete;
      if (polygone.length > w.polygone.length) w.polygone = polygone;
    }
    if (w) out.push(w);
  }
  return out.sort((x, y) => y.stufe - x.stufe || (x.ab ?? "").localeCompare(y.ab ?? ""));
}
