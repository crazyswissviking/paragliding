"use client";
import { useState, useEffect } from "react";
import { supabase } from "../supabase";

// Admin-Anmeldung über Supabase Auth. Der eigentliche Schutz sitzt in der Datenbank (RLS):
// Ohne Login darf niemand schreiben, auch wenn jemand diese Oberfläche umgeht.
export default function PasswortSchutz({ children }: { children: React.ReactNode }) {
  const [email, setEmail] = useState("");
  const [eingabe, setEingabe] = useState("");
  const [status, setStatus] = useState<"pruefe" | "zu" | "offen">("pruefe");
  const [fehler, setFehler] = useState("");
  const [laeuft, setLaeuft] = useState(false);

  useEffect(() => {
    let aktiv = true;
    supabase.auth.getSession().then(({ data }) => {
      if (aktiv) setStatus(data.session ? "offen" : "zu");
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_ereignis, session) => {
      if (aktiv) setStatus(session ? "offen" : "zu");
    });
    return () => {
      aktiv = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  async function pruefen(e?: React.FormEvent) {
    e?.preventDefault();
    if (laeuft || !email || !eingabe) return;
    setLaeuft(true);
    setFehler("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: eingabe });
    if (error) {
      setFehler(error.status === 429 ? "Zu viele Versuche. Bitte später nochmals." : "E-Mail oder Passwort falsch");
    } else {
      setEingabe("");
    }
    setLaeuft(false);
  }

  async function abmelden() {
    await supabase.auth.signOut();
  }

  if (status === "pruefe") {
    return <main style={{ padding: "40px", fontFamily: "sans-serif", textAlign: "center", color: "#888" }}>Einen Moment …</main>;
  }

  if (status === "offen") {
    return (
      <>
        {children}
        <button
          onClick={abmelden}
          style={{ position: "fixed", right: 12, bottom: 12, zIndex: 50, padding: "6px 12px", fontSize: 13, background: "white", border: "1px solid #ccc", borderRadius: 8, cursor: "pointer", color: "#555" }}
        >
          🔓 Abmelden
        </button>
      </>
    );
  }

  const feld = { width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #ddd", fontSize: "16px", marginBottom: "12px" } as const;
  return (
    <main style={{ padding: "40px", fontFamily: "sans-serif", maxWidth: "400px", margin: "100px auto" }}>
      <h1 style={{ fontSize: "24px", marginBottom: "8px" }}>🔒 Admin-Bereich</h1>
      <p style={{ color: "#888", marginBottom: "24px" }}>Bitte anmelden</p>
      <form onSubmit={pruefen}>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-Mail" autoComplete="username" style={feld} />
        <input type="password" value={eingabe} onChange={(e) => setEingabe(e.target.value)} placeholder="Passwort" autoComplete="current-password" style={feld} />
        <button
          type="submit"
          style={{ width: "100%", padding: "12px", background: laeuft ? "#888" : "#3355cc", color: "white", border: "none", borderRadius: "8px", fontSize: "16px", cursor: "pointer", fontWeight: "bold" }}
        >
          {laeuft ? "Prüfe …" : "Einloggen"}
        </button>
      </form>
      {fehler && <p style={{ color: "#c0392b", marginTop: "12px" }}>❌ {fehler}</p>}
    </main>
  );
}
