import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { COOKIE_NAME, SITZUNG_SEKUNDEN, istKonfiguriert, neuesToken, passwortStimmt } from "../../../lib/admin-sitzung";

export const dynamic = "force-dynamic";

// Fehlversuche pro IP bremsen (5 pro 15 Minuten). Im Speicher der Instanz, also nur eine Bremse, kein Ersatz für ein langes Passwort.
const fehlversuche = new Map<string, number[]>();

export async function POST(request: Request) {
  if (!istKonfiguriert()) {
    return NextResponse.json(
      { ok: false, text: "Admin-Login ist nicht eingerichtet: In Vercel fehlen ADMIN_PASSWORT und/oder ADMIN_SESSION_SECRET (mind. 16 Zeichen). Danach neu deployen." },
      { status: 503 },
    );
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unbekannt";
  const jetzt = Date.now();
  const bisher = (fehlversuche.get(ip) ?? []).filter((t) => jetzt - t < 15 * 60_000);
  if (bisher.length >= 5) {
    return NextResponse.json({ ok: false, text: "Zu viele Fehlversuche. Bitte in 15 Minuten nochmals." }, { status: 429 });
  }

  let passwort = "";
  try {
    const body = await request.json();
    passwort = typeof body?.passwort === "string" ? body.passwort : "";
  } catch {
    return NextResponse.json({ ok: false, text: "Ungültige Anfrage." }, { status: 400 });
  }

  if (!passwort || !passwortStimmt(passwort)) {
    bisher.push(jetzt);
    fehlversuche.set(ip, bisher);
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ ok: false, text: "Falsches Passwort" }, { status: 401 });
  }

  fehlversuche.delete(ip);
  const store = await cookies();
  store.set(COOKIE_NAME, neuesToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SITZUNG_SEKUNDEN,
  });
  return NextResponse.json({ ok: true });
}
