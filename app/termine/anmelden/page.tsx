"use client";
import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "../../supabase";

type Termin = {
  id: number;
  datum: string;
  wochentag: string;
  titel: string;
  max_teilnehmer: number;
};

const parseDate = (d: string) => {
  const [day, month, year] = d.split(".").map(Number);
  return new Date(year, month - 1, day).getTime();
};

function AnmeldenInhalt() {
  const searchParams = useSearchParams();
  const [termine, setTermine] = useState<Termin[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [termin, setTermin] = useState(searchParams.get("termin") || "");
  const [status, setStatus] = useState<"erfolg" | "fehler" | null>(null);
  const [loading, setLoading] = useState(false);
  const [plaetze, setPlaetze] = useState<Record<string, number>>({});
  const [abmeldeCode, setAbmeldeCode] = useState<string | null>(null);
  const [fehlerText, setFehlerText] = useState("");

  useEffect(() => {
    async function laden() {
      const { data: termineData } = await supabase
        .from("termine")
        .select("*")
        .eq("aktiv", true);

      const sortiert = (termineData || []).sort((a, b) => parseDate(a.datum) - parseDate(b.datum));
      setTermine(sortiert);

      let anmeldungenData: { termin: string }[] = [];
      try {
        const r = await fetch("/api/teilnehmer", { cache: "no-store" });
        const d = await r.json();
        if (d.ok) anmeldungenData = d.teilnehmer;
      } catch {}

      const zaehler: Record<string, number> = {};
      sortiert.forEach((t) => (zaehler[`${t.wochentag}, ${t.datum}`] = 0));
      anmeldungenData.forEach((a) => {
        if (zaehler[a.termin] !== undefined) zaehler[a.termin]++;
      });
      setPlaetze(zaehler);
    }
    laden();
  }, [status]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setStatus(null);

    setFehlerText("");
    try {
      const res = await fetch("/api/anmeldung", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, termin }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.ok) {
        setAbmeldeCode(d.code || null);
        setStatus("erfolg");
        setName("");
        setEmail("");
        setTermin("");
      } else {
        setFehlerText(d.text || "");
        setStatus("fehler");
      }
    } catch {
      setStatus("fehler");
    }
    setLoading(false);
  }

  const inputStyle = {
    width: "100%",
    padding: "10px",
    borderRadius: "8px",
    border: "1px solid rgba(255,255,255,0.2)",
    fontSize: "16px",
    background: "rgba(255,255,255,0.05)",
    color: "#ffffff",
  };

  return (
    <main style={{ padding: "40px", fontFamily: "sans-serif", maxWidth: "500px", margin: "0 auto" }}>
      <h1 style={{ fontSize: "28px", marginBottom: "8px", color: "#ffffff" }}>🪂 Vikingfly</h1>
      <h2 style={{ fontWeight: "normal", color: "#aaa", marginBottom: "30px" }}>Anmelden {termin && `– ${termine.find((t) => `${t.wochentag}, ${t.datum}` === termin)?.titel || ""}`}</h2>
      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: "20px" }}>
          <label style={{ display: "block", marginBottom: "6px", fontWeight: "bold", color: "#ccc" }}>Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            placeholder="Dein Name"
            style={inputStyle}
          />
        </div>
        <div style={{ marginBottom: "20px" }}>
          <label style={{ display: "block", marginBottom: "6px", fontWeight: "bold", color: "#ccc" }}>E-Mail</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="deine@email.com"
            style={inputStyle}
          />
        </div>
        <div style={{ marginBottom: "30px" }}>
          <label style={{ display: "block", marginBottom: "6px", fontWeight: "bold", color: "#ccc" }}>Event</label>
          {searchParams.get("termin") ? (
            <div style={{ padding: "12px", background: "rgba(51,85,204,0.2)", borderRadius: "8px", color: "#7799ff", fontWeight: "bold" }}>
              🟢 {termin}
            </div>
          ) : (
            <select
              value={termin}
              onChange={(e) => setTermin(e.target.value)}
              required
              style={{ ...inputStyle, cursor: "pointer" }}
            >
              <option value="" style={{ background: "#1a1a2e" }}>-- Event auswählen --</option>
              {termine.map((t) => {
                const label = `${t.wochentag}, ${t.datum}`;
                const belegt = plaetze[label] || 0;
                const voll = belegt >= t.max_teilnehmer;
                return (
                  <option key={t.id} value={label} disabled={voll} style={{ background: "#1a1a2e" }}>
                    {voll ? "🔴" : "🟢"} {label} ({belegt}/{t.max_teilnehmer} Plätze)
                  </option>
                );
              })}
            </select>
          )}
        </div>
        <button
          type="submit"
          disabled={loading || (termin !== "" && (plaetze[termin] || 0) >= (termine.find((t) => `${t.wochentag}, ${t.datum}` === termin)?.max_teilnehmer || 6))}
          style={{
            width: "100%",
            padding: "14px",
            background: loading ? "#555" : "#3355cc",
            color: "white",
            border: "none",
            borderRadius: "10px",
            fontSize: "16px",
            cursor: loading ? "not-allowed" : "pointer",
            fontWeight: "bold",
          }}
        >
          {loading ? "Wird gesendet..." : "Jetzt anmelden"}
        </button>
      </form>
      {status === "erfolg" && (
        <div style={{ marginTop: "20px", padding: "16px", background: "rgba(45,106,79,0.3)", borderRadius: "10px", color: "#6fcf97", border: "1px solid rgba(111,207,151,0.3)" }}>
          ✅ Anmeldung erfolgreich! Wir freuen uns auf dich.
          {abmeldeCode && (
            <p style={{ marginTop: "10px", fontSize: "14px" }}>
              Möchtest du dich später abmelden?{" "}
              <a href={`/termine/abmelden?code=${abmeldeCode}`} style={{ color: "#6fcf97", fontWeight: "bold" }}>
                Abmelde-Link speichern
              </a>
            </p>
          )}
        </div>
      )}
      {status === "fehler" && (
        <div style={{ marginTop: "20px", padding: "16px", background: "rgba(192,57,43,0.3)", borderRadius: "10px", color: "#e74c3c", border: "1px solid rgba(231,76,60,0.3)" }}>
          ❌ {fehlerText || "Etwas ist schiefgelaufen. Bitte versuche es nochmals."}
        </div>
      )}
    </main>
  );
}

export default function Anmelden() {
  return (
    <Suspense fallback={<p style={{ padding: "40px", color: "#fff" }}>Wird geladen...</p>}>
      <AnmeldenInhalt />
    </Suspense>
  );
}