"use client";
import { useState, useEffect } from "react";

export default function PasswortSchutz({ children }: { children: React.ReactNode }) {
  const [eingabe, setEingabe] = useState("");
  const [status, setStatus] = useState<"pruefe" | "zu" | "offen">("pruefe");
  const [fehler, setFehler] = useState("");
  const [laeuft, setLaeuft] = useState(false);

  // Der Server entscheidet anhand des httpOnly-Cookies, ob man angemeldet ist.
  useEffect(() => {
    let aktiv = true;
    fetch("/api/admin/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => aktiv && setStatus(d.ok ? "offen" : "zu"))
      .catch(() => aktiv && setStatus("zu"));
    return () => {
      aktiv = false;
    };
  }, []);

  async function pruefen() {
    if (laeuft || !eingabe) return;
    setLaeuft(true);
    setFehler("");
    try {
      const r = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passwort: eingabe }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok) {
        setEingabe("");
        setStatus("offen");
      } else {
        setFehler(d.text || "Anmeldung fehlgeschlagen");
      }
    } catch {
      setFehler("Keine Verbindung zum Server. Bitte nochmals versuchen.");
    }
    setLaeuft(false);
  }

  async function abmelden() {
    await fetch("/api/admin/logout", { method: "POST" }).catch(() => {});
    setStatus("zu");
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

  return (
    <main style={{ padding: "40px", fontFamily: "sans-serif", maxWidth: "400px", margin: "100px auto" }}>
      <h1 style={{ fontSize: "24px", marginBottom: "8px" }}>🔒 Admin-Bereich</h1>
      <p style={{ color: "#888", marginBottom: "24px" }}>Bitte Passwort eingeben</p>
      <input
        type="password"
        value={eingabe}
        onChange={(e) => setEingabe(e.target.value)}
        autoComplete="current-password"
        onKeyDown={(e) => e.key === "Enter" && pruefen()}
        placeholder="Passwort"
        style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #ddd", fontSize: "16px", marginBottom: "12px" }}
      />
      <button
        onClick={pruefen}
        style={{
          width: "100%",
          padding: "12px",
          background: "#3355cc",
          color: "white",
          border: "none",
          borderRadius: "8px",
          fontSize: "16px",
          cursor: "pointer",
          fontWeight: "bold",
        }}
      >
        {laeuft ? "Prüfe …" : "Einloggen"}
      </button>
      {fehler && (
        <p style={{ color: "#c0392b", marginTop: "12px" }}>❌ {fehler}</p>
      )}
    </main>
  );
}