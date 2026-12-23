import { NextResponse } from "next/server";
import { Resend } from "resend";
import { KEIN_KEY, esc, serverClient } from "../../lib/supabase-server";

export const dynamic = "force-dynamic";

const kurz = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Bremse: höchstens 10 Anmeldungen pro Stunde und IP (pro Serverinstanz).
const versuche = new Map<string, number[]>();
function zuViele(ip: string): boolean {
  const jetzt = Date.now();
  const liste = (versuche.get(ip) ?? []).filter((t) => jetzt - t < 3600_000);
  liste.push(jetzt);
  versuche.set(ip, liste);
  return liste.length > 10;
}

export async function POST(request: Request) {
  const db = serverClient();
  if (!db) return NextResponse.json(KEIN_KEY, { status: 503 });

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unbekannt";
  if (zuViele(ip)) return NextResponse.json({ ok: false, text: "Zu viele Anmeldungen. Bitte später nochmals." }, { status: 429 });

  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, text: "Ungültige Anfrage." }, { status: 400 });
  }
  const name = kurz(body.name, 100);
  const email = kurz(body.email, 200).toLowerCase();
  const termin = kurz(body.termin, 100);
  if (!name || !MAIL.test(email) || !termin) {
    return NextResponse.json({ ok: false, text: "Bitte Name, gültige E-Mail und Termin angeben." }, { status: 400 });
  }

  // Termin muss existieren und aktiv sein; freie Plätze prüfen.
  const { data: termine } = await db.from("termine").select("titel, datum, wochentag, max_teilnehmer").eq("aktiv", true);
  const t = (termine ?? []).find((x) => `${x.wochentag}, ${x.datum}` === termin);
  if (!t) return NextResponse.json({ ok: false, text: "Dieser Termin ist nicht (mehr) verfügbar." }, { status: 400 });

  const { data: bestehende, error: e1 } = await db.from("anmeldungen").select("email").eq("termin", termin);
  if (e1) return NextResponse.json({ ok: false, text: "Etwas ist schiefgelaufen. Bitte versuche es nochmals." }, { status: 500 });
  if ((bestehende?.length ?? 0) >= (t.max_teilnehmer || 6)) {
    return NextResponse.json({ ok: false, text: "Dieser Termin ist leider schon voll." }, { status: 409 });
  }
  if ((bestehende ?? []).some((b) => (b.email ?? "").toLowerCase() === email)) {
    return NextResponse.json({ ok: false, text: "Mit dieser E-Mail bist du für diesen Termin schon angemeldet." }, { status: 409 });
  }

  const { data, error } = await db.from("anmeldungen").insert({ name, email, termin }).select("abmelde_code").single();
  if (error || !data) {
    console.error("Anmeldung speichern:", error?.message);
    return NextResponse.json({ ok: false, text: "Etwas ist schiefgelaufen. Bitte versuche es nochmals." }, { status: 500 });
  }

  // Bestätigungsmail; ein Fehler hier macht die Anmeldung nicht ungültig.
  let mail = false;
  try {
    if (process.env.RESEND_API_KEY) {
      const resend = new Resend(process.env.RESEND_API_KEY);
      const link = `https://vikingfly.ch/termine/abmelden?code=${data.abmelde_code}`;
      const r = await resend.emails.send({
        from: "VikingFly <noreply@vikingfly.ch>",
        to: email,
        subject: `Anmeldebestätigung – ${t.titel || "Event"}, ${termin}`,
        html: `
      <div style="font-family: sans-serif; max-width: 500px; margin: 0 auto; padding: 40px;">
        <h1 style="color: #3355cc;">🪂 VikingFly</h1>
        <p>Hallo ${esc(name)}</p>
        <p>Deine Anmeldung wurde erfolgreich gespeichert!</p>
        <div style="background: #f0f4ff; padding: 16px; border-radius: 10px; margin: 20px 0;">
          <p style="margin: 0 0 4px; font-size: 18px; font-weight: bold;">${esc(t.titel || "Event")}</p>
          <p style="margin: 0; font-size: 14px; color: #555;">${esc(termin)}</p>
        </div>
        <p>Wir freuen uns auf dich! 🏔🪂</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;" />
        <p style="color: #888; font-size: 13px;">
          Falls du deine Anmeldung rückgängig machen möchtest, kannst du dich hier abmelden:
        </p>
        <a href="${link}" style="display: inline-block; padding: 10px 20px; background: #e74c3c; color: white; border-radius: 8px; text-decoration: none; font-size: 14px; font-weight: bold; margin-top: 8px;">
          ❌ Abmelden
        </a>
        <p style="color: #aaa; font-size: 12px; margin-top: 30px;">VikingFly – Wo Berge zu Flügeln werden</p>
      </div>
    `,
      });
      mail = !r.error;
      if (r.error) console.error("Bestätigungsmail:", r.error.message);
    }
  } catch (err) {
    console.error("Bestätigungsmail:", err);
  }

  return NextResponse.json({ ok: true, code: data.abmelde_code, mail });
}
