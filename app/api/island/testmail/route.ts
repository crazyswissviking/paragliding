import { NextResponse } from "next/server";
import { Resend } from "resend";
import { istAdmin } from "../../../lib/admin-auth";

export const dynamic = "force-dynamic";

// Testmail an die Adresse aus ISLAND_ANFRAGE_EMPFAENGER (Knopf im Admin-Bereich «Island»).
// Zeigt, woran der Versand scheitert. Gebremst auf 3 Versuche pro Stunde und Adresse.
const versuche = new Map<string, number[]>();

function maskiert(adr: string): string {
  const [name, domain] = adr.split("@");
  return domain ? `${name.slice(0, 1)}***@${domain}` : "***";
}

export async function POST(request: Request) {
  if (!(await istAdmin(request))) return NextResponse.json({ ok: false, text: "Nicht angemeldet. Bitte im Admin-Bereich neu einloggen." }, { status: 401 });
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unbekannt";
  const jetzt = Date.now();
  const liste = (versuche.get(ip) ?? []).filter((t) => jetzt - t < 3600_000);
  liste.push(jetzt);
  versuche.set(ip, liste);
  if (liste.length > 3) return NextResponse.json({ ok: false, text: "Zu viele Testmails. Bitte in einer Stunde nochmals." }, { status: 429 });

  const empfaenger = (process.env.ISLAND_ANFRAGE_EMPFAENGER ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!empfaenger.length) {
    return NextResponse.json({ ok: false, text: "ISLAND_ANFRAGE_EMPFAENGER ist in dieser Umgebung nicht gesetzt. In Vercel unter Environment Variables prüfen (Preview und Production anhaken) und danach neu deployen." });
  }
  if (!process.env.RESEND_API_KEY) {
    return NextResponse.json({ ok: false, text: "RESEND_API_KEY fehlt in dieser Umgebung." });
  }
  const resend = new Resend(process.env.RESEND_API_KEY);
  const r = await resend.emails.send({
    from: "VikingFly <noreply@vikingfly.ch>",
    to: empfaenger,
    subject: "VikingFly: Testmail für Island-Anfragen",
    html: "<p>Diese Testmail bestätigt, dass Island-Anfragen bei dir ankommen. 🪂</p>",
  });
  if (r.error) return NextResponse.json({ ok: false, text: `Resend meldet einen Fehler: ${r.error.message}` });
  return NextResponse.json({ ok: true, text: `Testmail gesendet an ${empfaenger.map(maskiert).join(", ")}. Schau auch im Spam-Ordner nach.` });
}
