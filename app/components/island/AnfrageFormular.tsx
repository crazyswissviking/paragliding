"use client";
import { useState } from "react";

const feld: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(255,255,255,0.08)", color: "#fff", fontSize: 16, fontFamily: "inherit" };
const label: React.CSSProperties = { display: "grid", gap: 6, fontSize: 14, fontWeight: 600, color: "#d5e2f1" };

export default function AnfrageFormular({ angebote }: { angebote: { id: number; titel: string }[] }) {
  const [status, setStatus] = useState<"bereit" | "sendet" | "ok" | "fehler">("bereit");
  const [meldung, setMeldung] = useState("");

  async function senden(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = Object.fromEntries(new FormData(form).entries());
    setStatus("sendet");
    setMeldung("");
    try {
      const res = await fetch("/api/island/anfrage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) });
      const j = (await res.json().catch(() => ({}))) as { fehler?: string };
      if (!res.ok) throw new Error(j.fehler || "Senden fehlgeschlagen");
      form.reset();
      setStatus("ok");
    } catch (err) {
      setMeldung(err instanceof Error ? err.message : "Senden fehlgeschlagen");
      setStatus("fehler");
    }
  }

  if (status === "ok") {
    return (
      <div role="status" style={{ padding: 28, borderRadius: 16, background: "rgba(111,211,168,0.12)", border: "1px solid rgba(111,211,168,0.5)", color: "#e9f1fb", fontSize: 17, lineHeight: 1.6 }}>
        <strong>Danke für deine Anfrage! 🌋</strong>
        <br />
        Wir melden uns so schnell wie möglich bei dir. Eine Bestätigung ist unterwegs an deine E-Mail-Adresse.
      </div>
    );
  }

  return (
    <form onSubmit={senden} style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
        <label style={label}>Name *<input name="name" required maxLength={120} autoComplete="name" style={feld} /></label>
        <label style={label}>E-Mail *<input name="email" type="email" required maxLength={200} autoComplete="email" style={feld} /></label>
        <label style={label}>Telefon (optional)<input name="telefon" type="tel" maxLength={40} autoComplete="tel" style={feld} /></label>
        <label style={label}>
          Angebot
          <select name="angebot" style={feld} defaultValue="">
            <option value="" style={{ color: "#000" }}>Individuelle Anfrage</option>
            {angebote.map((a) => (
              <option key={a.id} value={a.titel} style={{ color: "#000" }}>{a.titel}</option>
            ))}
          </select>
        </label>
        <label style={label}>Personen<input name="personen" type="number" min={1} max={50} defaultValue={2} style={feld} /></label>
        <label style={label}>Wunschzeitraum<input name="zeitraum" maxLength={120} placeholder="z. B. Juli 2027" style={feld} /></label>
      </div>
      <label style={label}>Nachricht<textarea name="nachricht" rows={5} maxLength={3000} placeholder="Erfahrung, Wünsche, Fragen …" style={{ ...feld, resize: "vertical" }} /></label>
      {/* Honigtopf gegen Spam-Roboter: für Menschen unsichtbar */}
      <div aria-hidden="true" style={{ position: "absolute", left: "-9999px" }}>
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 14, color: "#c9d8ea", lineHeight: 1.5 }}>
        <input type="checkbox" name="einwilligung" required style={{ marginTop: 4, width: 18, height: 18 }} />
        <span>Ich bin einverstanden, dass meine Angaben zur Bearbeitung der Anfrage gespeichert und per E-Mail beantwortet werden. *</span>
      </label>
      <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
        <button type="submit" className="vf-knopf" disabled={status === "sendet"} style={{ opacity: status === "sendet" ? 0.7 : 1 }}>
          {status === "sendet" ? "Wird gesendet …" : "Anfrage senden"}
        </button>
        {status === "fehler" && <span role="alert" style={{ color: "#ff9a8a", fontSize: 14 }}>{meldung}</span>}
      </div>
    </form>
  );
}
