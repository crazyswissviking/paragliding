"use client";
// Admin: Island-Angebote verwalten (Anfragen stehen im Supabase-Dashboard in der Tabelle island_anfragen und kommen per E-Mail).
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../supabase";
import PasswortSchutz from "../passwort";
import { adminFetch } from "../../lib/admin-fetch";

const CLOUD_NAME = "dnfnng4mm";
const UPLOAD_PRESET = "li5gwyqb";

async function cloudinaryUpload(file: File): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("upload_preset", UPLOAD_PRESET);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`, { method: "POST", body: fd });
  const j = await res.json();
  if (!j.secure_url) throw new Error("Upload fehlgeschlagen");
  return j.secure_url as string;
}

type Angebot = { id?: number; titel: string; beschreibung: string; kategorie: string; dauer: string; preis: string; bild_url: string; reihenfolge: number; aktiv: boolean };
const leer = (): Angebot => ({ titel: "", beschreibung: "", kategorie: "Hike", dauer: "", preis: "", bild_url: "", reihenfolge: 100, aktiv: true });
const inp: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: 8, borderRadius: 6, border: "1px solid #ccc", fontSize: 14 };

function Inhalt() {
  const [liste, setListe] = useState<Angebot[]>([]);
  const [form, setForm] = useState<Angebot | null>(null);
  const [meldung, setMeldung] = useState("");
  const [laedt, setLaedt] = useState(false);

  const laden = useCallback(async () => {
    const { data, error } = await supabase.from("island_angebote").select("*").order("reihenfolge").order("id");
    if (error) {
      setMeldung(
        /failed to fetch|networkerror|load failed/i.test(error.message)
          ? "Supabase ist von diesem Browser aus nicht erreichbar (Netzwerk, VPN, Adblocker oder Projekt pausiert). Das hat nichts mit island.sql zu tun."
          : `Fehler beim Laden: ${error.message} (Wurde supabase/island.sql ausgeführt?)`,
      );
    }
    else setListe((data as Angebot[]) ?? []);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    laden();
  }, [laden]);

  async function speichern() {
    if (!form || !form.titel.trim()) return setMeldung("Bitte einen Titel eingeben.");
    const { id, ...rest } = form;
    const { error } = id ? await supabase.from("island_angebote").update(rest).eq("id", id) : await supabase.from("island_angebote").insert(rest);
    if (error) return setMeldung(`Fehler: ${error.message}`);
    setForm(null);
    setMeldung("Gespeichert ✓");
    laden();
  }
  async function loeschen(a: Angebot) {
    if (!a.id || !confirm(`«${a.titel}» wirklich löschen?`)) return;
    const { error } = await supabase.from("island_angebote").delete().eq("id", a.id);
    setMeldung(error ? `Fehler: ${error.message}` : "Gelöscht ✓");
    laden();
  }
  async function bild(f: File | undefined) {
    if (!f || !form) return;
    setLaedt(true);
    try {
      setForm({ ...form, bild_url: await cloudinaryUpload(f) });
    } catch (e) {
      setMeldung(e instanceof Error ? e.message : "Upload fehlgeschlagen");
    }
    setLaedt(false);
  }

  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "24px 16px 60px", color: "#fff" }}>
      <h1 style={{ fontSize: 26 }}>🌋 Island-Angebote</h1>
      <p style={{ color: "#aab", fontSize: 14 }}>Anfragen findest du im Supabase-Dashboard in der Tabelle <code>island_anfragen</code>; wenn <code>ISLAND_ANFRAGE_EMPFAENGER</code> gesetzt ist, kommen sie zusätzlich per E-Mail.</p>
      <button
        onClick={async () => {
          setMeldung("Testmail wird gesendet …");
          try {
            const r = await adminFetch("/api/island/testmail", { method: "POST" });
            const d = (await r.json()) as { text?: string };
            setMeldung(d.text ?? "Keine Antwort");
          } catch {
            setMeldung("Testmail: Server nicht erreichbar");
          }
        }}
        style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.3)", background: "transparent", color: "#fff", cursor: "pointer", marginBottom: 12 }}
      >
        ✉️ Testmail für Anfragen senden
      </button>
      {meldung && <p role="status" style={{ background: "rgba(255,255,255,0.1)", padding: 10, borderRadius: 8 }}>{meldung}</p>}

      {!form && <button onClick={() => setForm(leer())} style={{ padding: "10px 16px", borderRadius: 8, border: "none", background: "#3355cc", color: "#fff", fontWeight: "bold", cursor: "pointer" }}>+ Neues Angebot</button>}

      {form && (
        <div style={{ background: "#fff", color: "#111", borderRadius: 12, padding: 16, display: "grid", gap: 12, marginTop: 12 }}>
          <label>Titel<input style={inp} value={form.titel} onChange={(e) => setForm({ ...form, titel: e.target.value })} /></label>
          <label>Beschreibung<textarea style={{ ...inp, minHeight: 100 }} value={form.beschreibung} onChange={(e) => setForm({ ...form, beschreibung: e.target.value })} /></label>
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
            <label>Kategorie
              <select style={inp} value={form.kategorie} onChange={(e) => setForm({ ...form, kategorie: e.target.value })}>
                <option>Hike</option><option>Fly</option><option>Kombi</option>
              </select>
            </label>
            <label>Dauer<input style={inp} value={form.dauer} placeholder="7 Tage" onChange={(e) => setForm({ ...form, dauer: e.target.value })} /></label>
            <label>Preis<input style={inp} value={form.preis} placeholder="ab CHF …" onChange={(e) => setForm({ ...form, preis: e.target.value })} /></label>
            <label>Reihenfolge<input style={inp} type="number" value={form.reihenfolge} onChange={(e) => setForm({ ...form, reihenfolge: Number(e.target.value) })} /></label>
          </div>
          <label>Bild<input type="file" accept="image/*" onChange={(e) => bild(e.target.files?.[0])} /></label>
          {laedt && <span>Bild wird hochgeladen …</span>}
          {form.bild_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={form.bild_url} alt="" style={{ maxWidth: 240, borderRadius: 8 }} />
          )}
          <label><input type="checkbox" checked={form.aktiv} onChange={(e) => setForm({ ...form, aktiv: e.target.checked })} /> Aktiv (auf der Seite sichtbar)</label>
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={speichern} style={{ padding: "10px 16px", borderRadius: 8, border: "none", background: "#2f8f5b", color: "#fff", fontWeight: "bold", cursor: "pointer" }}>Speichern</button>
            <button onClick={() => setForm(null)} style={{ padding: "10px 16px", borderRadius: 8, border: "1px solid #ccc", background: "#fff", cursor: "pointer" }}>Abbrechen</button>
          </div>
        </div>
      )}

      <ul style={{ listStyle: "none", padding: 0, marginTop: 20, display: "grid", gap: 10 }}>
        {liste.map((a) => (
          <li key={a.id} style={{ background: "rgba(255,255,255,0.08)", borderRadius: 10, padding: 12, display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", opacity: a.aktiv ? 1 : 0.55 }}>
            <span><strong>{a.titel}</strong><br /><small style={{ color: "#aab" }}>{[a.kategorie, a.dauer, a.preis, a.aktiv ? null : "inaktiv"].filter(Boolean).join(" · ")}</small></span>
            <span style={{ display: "flex", gap: 8 }}>
              <button onClick={() => setForm(a)} style={{ padding: "6px 12px", borderRadius: 6, border: "none", cursor: "pointer" }}>Bearbeiten</button>
              <button onClick={() => loeschen(a)} style={{ padding: "6px 12px", borderRadius: 6, border: "none", background: "#c0392b", color: "#fff", cursor: "pointer" }}>Löschen</button>
            </span>
          </li>
        ))}
      </ul>
    </main>
  );
}

export default function IslandAdmin() {
  return (
    <PasswortSchutz>
      <Inhalt />
    </PasswortSchutz>
  );
}
