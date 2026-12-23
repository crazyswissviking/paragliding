"use client";
import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";

function AbmeldenInhalt() {
  const searchParams = useSearchParams();
  const code = searchParams.get("code");
  const [anmeldung, setAnmeldung] = useState<{ name: string; termin: string } | null>(null);
  const [status, setStatus] = useState<"laden" | "gefunden" | "abgemeldet" | "fehler">("laden");

  useEffect(() => {
    async function laden() {
      if (!code) { setStatus("fehler"); return; }
      try {
        const r = await fetch(`/api/abmeldung?code=${encodeURIComponent(code)}`, { cache: "no-store" });
        const d = await r.json();
        if (r.ok && d.ok) {
          setAnmeldung({ name: d.name, termin: d.termin });
          setStatus("gefunden");
        } else {
          setStatus("fehler");
        }
      } catch {
        setStatus("fehler");
      }
    }
    laden();
  }, [code]);

  async function abmelden() {
    try {
      const r = await fetch("/api/abmeldung", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const d = await r.json().catch(() => ({}));
      setStatus(r.ok && d.ok ? "abgemeldet" : "fehler");
    } catch {
      setStatus("fehler");
    }
  }

  return (
    <main style={{ padding: "40px", fontFamily: "sans-serif", maxWidth: "500px", margin: "100px auto" }}>
      <h1 style={{ fontSize: "28px", marginBottom: "8px" }}>🪂 Swissgliders Members</h1>
      <h2 style={{ fontWeight: "normal", color: "#555", marginBottom: "30px" }}>Abmeldung</h2>

      {status === "laden" && <p style={{ color: "#888" }}>Wird geladen...</p>}

      {status === "fehler" && (
        <div style={{ padding: "16px", background: "#fdecea", borderRadius: "10px", color: "#c0392b" }}>
          ❌ Anmeldung nicht gefunden. Der Link ist ungültig oder du bist schon abgemeldet. Bei Fragen melde dich bei VikingFly.
        </div>
      )}

      {status === "gefunden" && anmeldung && (
        <div>
          <div style={{ padding: "20px", border: "1px solid #ddd", borderRadius: "12px", marginBottom: "24px" }}>
            <p style={{ margin: "0 0 8px", fontSize: "14px", color: "#888" }}>Anmeldung gefunden:</p>
            <p style={{ margin: "0 0 4px", fontWeight: "bold", fontSize: "18px" }}>{anmeldung.name}</p>
            <p style={{ margin: "0", color: "#555" }}>🌕 {anmeldung.termin}</p>
          </div>
          <p style={{ color: "#555", marginBottom: "20px" }}>Möchtest du dich von diesem Termin abmelden?</p>
          <button
            onClick={abmelden}
            style={{
              width: "100%",
              padding: "14px",
              background: "#c0392b",
              color: "white",
              border: "none",
              borderRadius: "10px",
              fontSize: "16px",
              cursor: "pointer",
              fontWeight: "bold",
            }}
          >
            Ja, abmelden
          </button>
        </div>
      )}

      {status === "abgemeldet" && (
        <div style={{ padding: "16px", background: "#e6f4ea", borderRadius: "10px", color: "#2d6a4f" }}>
          ✅ Du wurdest erfolgreich abgemeldet.
        </div>
      )}
    </main>
  );
}

export default function Abmelden() {
  return (
    <Suspense fallback={<p style={{ padding: "40px" }}>Wird geladen...</p>}>
      <AbmeldenInhalt />
    </Suspense>
  );
}