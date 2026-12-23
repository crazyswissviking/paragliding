// Sprache auf dem Server bestimmen: Cookie, sonst Browsersprache, sonst Deutsch.
import { cookies, headers } from "next/headers";
import { COOKIE, STANDARD, ausAcceptLanguage, istSprache, type Sprache } from "./sprachen";
import { uebersetze, type TextSchluessel } from "./uebersetzen";

export async function holeSprache(): Promise<Sprache> {
  const wert = (await cookies()).get(COOKIE)?.value;
  if (istSprache(wert)) return wert;
  try {
    return ausAcceptLanguage((await headers()).get("accept-language"));
  } catch {
    return STANDARD;
  }
}

export async function holeT() {
  const sprache = await holeSprache();
  return { sprache, t: (schluessel: TextSchluessel, werte?: Record<string, string | number>) => uebersetze(sprache, schluessel, werte) };
}
