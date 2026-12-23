import { NextResponse } from "next/server";
import { Resend } from "resend";
import { supabase } from "../../../supabase";
import { STANDARD, istSprache, type Sprache } from "../../../lib/i18n/sprachen";
import { uebersetze, type TextSchluessel } from "../../../lib/i18n/uebersetzen";

export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const kurz = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// einfache Bremse gegen Missbrauch: höchstens 5 Anfragen pro Stunde und Adresse (pro Server-Instanz)
const versuche = new Map<string, number[]>();
function zuViele(ip: string): boolean {
  const jetzt = Date.now();
  const liste = (versuche.get(ip) ?? []).filter((t) => jetzt - t < 3600_000);
  liste.push(jetzt);
  versuche.set(ip, liste);
  return liste.length > 5;
}

export async function POST(request: Request) {
  let d: Record<string, unknown>;
  try {
    d = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ fehler: uebersetze(STANDARD, "api.ungueltig") }, { status: 400 });
  }
  const sprache: Sprache = istSprache(d.sprache) ? d.sprache : STANDARD;
  const t = (k: TextSchluessel, w?: Record<string, string | number>) => uebersetze(sprache, k, w);
  if (kurz(d.website, 100)) return NextResponse.json({ ok: true }); // Honigtopf: Roboter stillschweigend ignorieren

  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unbekannt";
  if (zuViele(ip)) return NextResponse.json({ fehler: t("api.zuViele") }, { status: 429 });

  const name = kurz(d.name, 120), email = kurz(d.email, 200), telefon = kurz(d.telefon, 40), angebot = kurz(d.angebot, 200), zeitraum = kurz(d.zeitraum, 120), nachricht = kurz(d.nachricht, 3000);
  const personen = Math.min(50, Math.max(1, Number(d.personen) || 1));
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ fehler: t("api.nameEmail") }, { status: 400 });
  if (!d.einwilligung) return NextResponse.json({ fehler: t("api.einwilligung") }, { status: 400 });

  let gespeichert = false;
  const { error } = await supabase.from("island_anfragen").insert({ name, email, telefon, angebot, personen, zeitraum, nachricht });
  if (error) console.error("Island-Anfrage speichern:", error.message);
  else gespeichert = true;

  let gesendet = false;
  let mail = "nicht konfiguriert (ISLAND_ANFRAGE_EMPFAENGER fehlt)";
  const empfaenger = process.env.ISLAND_ANFRAGE_EMPFAENGER;
  if (empfaenger && !process.env.RESEND_API_KEY) mail = "Fehler: RESEND_API_KEY fehlt";
  if (process.env.RESEND_API_KEY) {
    const resend = new Resend(process.env.RESEND_API_KEY);
    if (empfaenger) {
      const r = await resend.emails.send({
        from: "VikingFly <noreply@vikingfly.ch>",
        to: empfaenger.split(",").map((s) => s.trim()).filter(Boolean),
        replyTo: email,
        subject: `Island-Anfrage von ${name}${angebot ? ` – ${angebot}` : ""}`,
        html: `<div style="font-family:sans-serif;max-width:560px"><h2>🌋 Neue Island-Anfrage</h2>
          <p><b>Name:</b> ${esc(name)}<br><b>E-Mail:</b> ${esc(email)}<br><b>Telefon:</b> ${esc(telefon) || "–"}<br><b>Angebot:</b> ${esc(angebot) || "individuell"}<br><b>Personen:</b> ${personen}<br><b>Zeitraum:</b> ${esc(zeitraum) || "–"}<br><b>Sprache:</b> ${sprache.toUpperCase()}</p>
          <p style="white-space:pre-wrap">${esc(nachricht) || "(keine Nachricht)"}</p></div>`,
      });
      if (r.error) {
        mail = `Fehler: ${r.error.message}`;
        console.error("Island-Anfrage Mail:", r.error.message);
      } else {
        gesendet = true;
        mail = "gesendet";
      }
    }
    // Bestätigung an die anfragende Person (Fehler hier ist nicht kritisch)
    await resend.emails
      .send({
        from: "VikingFly <noreply@vikingfly.ch>",
        to: email,
        subject: t("mail.betreff"),
        html: `<div style="font-family:sans-serif;max-width:520px"><h2 style="color:#2f78c6">🪂 VikingFly</h2><p>${esc(t("mail.hallo", { name }))}</p>
          <p>${t("mail.danke", { angebot: angebot ? esc(t("mail.zu", { angebot })) : "" })}</p>
          <p style="color:#888;font-size:13px">VikingFly – ${t("tagline").split(" – ")[0]}</p></div>`,
      })
      .catch(() => null);
  }

  if (!gespeichert && !gesendet) return NextResponse.json({ fehler: t("api.nichtGespeichert") }, { status: 502 });
  return NextResponse.json({ ok: true, gespeichert, mail });
}
