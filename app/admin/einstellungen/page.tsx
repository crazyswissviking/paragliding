"use client";
import { useState, useEffect } from "react";
import { supabase } from "../../supabase";
import PasswortSchutz from "../passwort";
import IslandKarteSchalter from "./IslandKarteSchalter";
import { eigenesVideo, HERO_MARKE, HERO_MAX_MB, HERO_SCHLUESSEL } from "../../lib/heroVideo";

const CLOUD_NAME = "dnfnng4mm";
const UPLOAD_PRESET = "li5gwyqb";

async function cloudinaryUpload(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", UPLOAD_PRESET);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/auto/upload`, { method: "POST", body: formData });
  const data = await res.json();
  return data.secure_url;
}

export default function AdminEinstellungen() {
  const [wert, setWert] = useState("");
  const [eingabe, setEingabe] = useState("");
  const [uploading, setUploading] = useState(false);
  const [meldung, setMeldung] = useState<{ gut: boolean; text: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const video = eigenesVideo(wert);

  useEffect(() => {
    async function laden() {
      const { data } = await supabase.from("einstellungen").select("wert").eq("schluessel", HERO_SCHLUESSEL).maybeSingle();
      if (data) setWert(data.wert ?? "");
      setLoading(false);
    }
    laden();
  }, []);

  // url = "" stellt das Standardvideo wieder ein
  async function speichern(url: string) {
    const neu = url ? url + HERO_MARKE : "";
    const { data, error } = await supabase.from("einstellungen").update({ wert: neu }).eq("schluessel", HERO_SCHLUESSEL).select();
    if (error || !data?.length) {
      setMeldung({ gut: false, text: "Nicht gespeichert. Bitte neu anmelden und nochmals versuchen." });
      return;
    }
    setWert(neu);
    setEingabe("");
    setMeldung({ gut: true, text: "Gespeichert – die Startseite zeigt jetzt " + (url ? "dieses Video." : "wieder das Standardvideo.") });
  }

  async function hochladen(file: File) {
    if (file.size > HERO_MAX_MB * 1024 * 1024) {
      setMeldung({ gut: false, text: `Die Datei ist ${Math.round(file.size / 1024 / 1024)} MB gross, möglich sind höchstens ${HERO_MAX_MB} MB. Bitte vorher verkleinern (z. B. 1080p, 30 Sekunden).` });
      return;
    }
    setUploading(true);
    setMeldung(null);
    try {
      const url = await cloudinaryUpload(file);
      if (!url) throw new Error("keine Adresse");
      // Verkleinerte Fassungen gleich erzeugen lassen, damit die ersten Besucher nicht warten
      const v = eigenesVideo(url + HERO_MARKE);
      const proben = await Promise.all([v?.gross, v?.mobil, v?.poster].map((u) => (u ? fetch(u).then((r) => r.ok) : true)));
      if (proben.every(Boolean)) await speichern(url);
      else setMeldung({ gut: false, text: "Das Video wurde hochgeladen, liess sich aber nicht umrechnen. Die Startseite bleibt wie bisher." });
    } catch {
      setMeldung({ gut: false, text: "Das Hochladen hat nicht geklappt." });
    } finally {
      setUploading(false);
    }
  }

  return (
    <PasswortSchutz>
      <main style={{ padding: "40px", fontFamily: "sans-serif", maxWidth: "600px", margin: "0 auto" }}>
        <h1 style={{ fontSize: "28px", marginBottom: "8px" }}>⚙️ Einstellungen</h1>
        <h2 style={{ fontWeight: "normal", color: "#555", marginBottom: "30px" }}>Admin – Allgemeine Einstellungen</h2>

        {loading ? <p>Wird geladen...</p> : (
          <div style={{ border: "1px solid #ddd", borderRadius: "12px", padding: "24px", background: "#fff", color: "#0b1b2e" }}>
            <h3 style={{ margin: "0 0 12px", fontSize: "18px" }}>🎥 Hintergrund-Video Hauptseite</h3>
            <p style={{ margin: "0 0 16px", fontSize: 14, color: "#555" }}>Zurzeit läuft {video ? "Dein eigenes Video:" : "das Standardvideo."}</p>

            {video && (
              <video src={video.gross} poster={video.poster ?? undefined} controls muted style={{ width: "100%", borderRadius: "8px", marginBottom: "16px", maxHeight: "200px", objectFit: "cover" }} />
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div>
                <label style={{ display: "block", marginBottom: "4px", fontWeight: "bold", fontSize: "13px" }}>Neues Video hochladen (höchstens {HERO_MAX_MB} MB, ohne Ton abgespielt)</label>
                <label style={{ display: "inline-block", padding: "10px 20px", background: uploading ? "#aaa" : "#3355cc", color: "white", borderRadius: "8px", cursor: "pointer", fontSize: "14px", fontWeight: "bold" }}>
                  {uploading ? "⏳ Wird hochgeladen..." : "📁 Video hochladen"}
                  <input type="file" accept="video/*" style={{ display: "none" }} disabled={uploading} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void hochladen(file); }} />
                </label>
              </div>

              <div>
                <label style={{ display: "block", marginBottom: "4px", fontWeight: "bold", fontSize: "13px" }}>Oder Video-Adresse eingeben</label>
                <div style={{ display: "flex", gap: "8px" }}>
                  <input type="url" value={eingabe} onChange={(e) => setEingabe(e.target.value)} placeholder="https://res.cloudinary.com/..." style={{ flex: 1, padding: "8px", borderRadius: "6px", border: "1px solid #ddd", fontSize: "14px" }} />
                  <button type="button" disabled={!eingabe.trim().startsWith("https://")} onClick={() => speichern(eingabe.trim())} style={{ padding: "8px 16px", background: "#3355cc", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", fontSize: "14px", fontWeight: "bold", opacity: eingabe.trim().startsWith("https://") ? 1 : 0.5 }}>
                    💾 Speichern
                  </button>
                </div>
              </div>

              {video && (
                <button type="button" onClick={() => speichern("")} style={{ alignSelf: "flex-start", padding: "8px 16px", background: "white", border: "1px solid #ccc", borderRadius: "6px", cursor: "pointer", fontSize: "14px" }}>
                  ↩️ Standardvideo verwenden
                </button>
              )}

              {meldung && <p role="status" style={{ color: meldung.gut ? "#2d6a4f" : "#b00020", fontWeight: "bold", margin: 0 }}>{meldung.text}</p>}
            </div>
          </div>
        )}

        <IslandKarteSchalter />
      </main>
    </PasswortSchutz>
  );
}
