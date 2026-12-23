import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// Admin-Anmeldung auf dem Server:
// - Passwort steht nur in der Vercel-Variable ADMIN_PASSWORT (nicht im Code).
// - Nach dem Login setzt der Server ein signiertes httpOnly-Cookie (ADMIN_SESSION_SECRET).
export const COOKIE_NAME = "vf-admin";
export const SITZUNG_SEKUNDEN = 12 * 60 * 60;

function geheimnis(): string | null {
  const s = process.env.ADMIN_SESSION_SECRET;
  return s && s.length >= 16 ? s : null;
}

export function istKonfiguriert(): boolean {
  return Boolean(process.env.ADMIN_PASSWORT) && geheimnis() !== null;
}

function signiere(ablauf: string, secret: string): string {
  return createHmac("sha256", secret).update(`vf-admin:${ablauf}`).digest("hex");
}

export function neuesToken(): string {
  const secret = geheimnis();
  if (!secret) throw new Error("ADMIN_SESSION_SECRET fehlt oder ist zu kurz (mind. 16 Zeichen).");
  const ablauf = String(Date.now() + SITZUNG_SEKUNDEN * 1000);
  return `${ablauf}.${signiere(ablauf, secret)}`;
}

function gleich(a: string, b: string): boolean {
  const x = createHmac("sha256", "vf-vergleich").update(a).digest();
  const y = createHmac("sha256", "vf-vergleich").update(b).digest();
  return timingSafeEqual(x, y);
}

export function passwortStimmt(eingabe: string): boolean {
  const soll = process.env.ADMIN_PASSWORT;
  if (!soll) return false;
  return gleich(eingabe, soll);
}

export function tokenGueltig(token: string | undefined): boolean {
  const secret = geheimnis();
  if (!secret || !token) return false;
  const [ablauf, sig] = token.split(".");
  if (!ablauf || !sig || !/^\d+$/.test(ablauf)) return false;
  if (Number(ablauf) < Date.now()) return false;
  return gleich(sig, signiere(ablauf, secret));
}

export async function istAdmin(): Promise<boolean> {
  const store = await cookies();
  return tokenGueltig(store.get(COOKIE_NAME)?.value);
}
