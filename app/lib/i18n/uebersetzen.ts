import { TEXTE } from "./texte";
import type { Sprache } from "./sprachen";

export type TextSchluessel = keyof typeof TEXTE;

// «{name}» im Text wird durch den Wert ersetzt
export function uebersetze(sprache: Sprache, schluessel: TextSchluessel, werte?: Record<string, string | number>): string {
  let text: string = TEXTE[schluessel][sprache];
  if (werte) for (const [k, v] of Object.entries(werte)) text = text.replaceAll(`{${k}}`, String(v));
  return text;
}
