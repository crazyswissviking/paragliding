// Sprachen der Seite. Ohne Abhängigkeiten, damit Server, Browser und API-Routen es nutzen können.
export const SPRACHEN = ["de", "en", "is"] as const;
export type Sprache = (typeof SPRACHEN)[number];
export const STANDARD: Sprache = "de";
export const COOKIE = "vf-sprache";

export const SPRACHNAMEN: Record<Sprache, string> = { de: "Deutsch", en: "English", is: "Íslenska" };
export const OG_LOCALE: Record<Sprache, string> = { de: "de_CH", en: "en_GB", is: "is_IS" };
// Für Datums- und Zahlenformate
export const FORMAT_LOCALE: Record<Sprache, string> = { de: "de-CH", en: "en-GB", is: "is-IS" };

export function istSprache(x: unknown): x is Sprache {
  return typeof x === "string" && (SPRACHEN as readonly string[]).includes(x);
}

// Beste Sprache aus dem Accept-Language-Header, sonst Deutsch
export function ausAcceptLanguage(header: string | null | undefined): Sprache {
  if (!header) return STANDARD;
  const eintraege = header
    .split(",")
    .map((teil) => {
      const [tag, ...rest] = teil.trim().split(";");
      const q = Number(rest.find((r) => r.trim().startsWith("q="))?.trim().slice(2));
      return { sprache: tag.trim().toLowerCase().split("-")[0], q: Number.isFinite(q) ? q : 1 };
    })
    .filter((e) => e.sprache)
    .sort((a, b) => b.q - a.q);
  for (const e of eintraege) if (istSprache(e.sprache)) return e.sprache;
  return STANDARD;
}
