"use client";
// Admin: Gleitschirm-Startplätze der Island-Karte verwalten (Tabelle island_startplaetze, SQL: supabase/island-startplaetze.sql).
import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { supabase } from "../../supabase";
import PasswortSchutz from "../passwort";
import { RICHTUNGEN } from "../../lib/i18n/texte";
import type { Startplatz } from "../../lib/island/startplaetze";

const PositionsKarte = dynamic(() => import("./PositionsKarte"), { ssr: false, loading: () => <div style={{ height: 300, background: "#dbe8ee", borderRadius: 8 }} /> });

const TABELLE = "island_startplaetze";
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

type Zeile = Startplatz & { id: number; aktiv: boolean };
// Formular: Zahlen als Text, damit man frei tippen kann
type Form = {
  id?: number; name: string; lat: string; lng: string; richtungen: number[]; aktiv: boolean;
  beschreibung: string; beschreibung_en: string; beschreibung_is: string; schwierigkeit: string; hoehe: string;
  zustieg: string; parkplatz: string; park_lat: string; park_lng: string; landeplatz: string; gefahren: string;
  bilder: string[]; max_wind: string; max_boe: string; geprueft_am: string;
};
const leer = (): Form => ({ name: "", lat: "", lng: "", richtungen: [], aktiv: true, beschreibung: "", beschreibung_en: "", beschreibung_is: "", schwierigkeit: "", hoehe: "", zustieg: "", parkplatz: "", park_lat: "", park_lng: "", landeplatz: "", gefahren: "", bilder: [], max_wind: "", max_boe: "", geprueft_am: "" });
const alsText = (x: number | string | null | undefined) => (x == null ? "" : String(x));
const zuForm = (z: Zeile): Form => ({
  id: z.id, name: z.name, lat: alsText(z.lat), lng: alsText(z.lng), richtungen: z.richtungen ?? [], aktiv: z.aktiv,
  beschreibung: alsText(z.beschreibung), beschreibung_en: alsText(z.beschreibung_en), beschreibung_is: alsText(z.beschreibung_is),
  schwierigkeit: alsText(z.schwierigkeit), hoehe: alsText(z.hoehe), zustieg: alsText(z.zustieg), parkplatz: alsText(z.parkplatz),
  park_lat: alsText(z.park_lat), park_lng: alsText(z.park_lng), landeplatz: alsText(z.landeplatz), gefahren: alsText(z.gefahren),
  bilder: z.bilder ?? [], max_wind: alsText(z.max_wind), max_boe: alsText(z.max_boe), geprueft_am: alsText(z.geprueft_am),
});
// leer → null, ungültig → NaN
const zahl = (s: string) => (s.trim() === "" ? null : Number(s.trim().replace(",", ".")));
const ganz = (s: string) => { const z = zahl(s); return z == null ? null : Math.round(z); };
const imGebiet = (lat: number | null, lng: number | null) => lat != null && lng != null && lat >= 62 && lat <= 68 && lng >= -26 && lng <= -12;

const inp: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: 8, borderRadius: 6, border: "1px solid #ccc", fontSize: 16, background: "#fff", color: "#111" };
const spalten: React.CSSProperties = { display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" };
const knopf = (bg: string, farbe = "#fff"): React.CSSProperties => ({ padding: "9px 14px", borderRadius: 8, border: bg === "#fff" ? "1px solid #ccc" : "none", background: bg, color: farbe, fontWeight: 600, cursor: "pointer", fontSize: 14 });

function Schalter({ an, name, onClick, gesperrt }: { an: boolean; name: string; onClick: () => void; gesperrt: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={an} aria-label={`${name} ${an ? "ausschalten" : "einschalten"}`} disabled={gesperrt} onClick={onClick}
      style={{ width: 52, height: 30, borderRadius: 999, border: "none", padding: 3, cursor: "pointer", background: an ? "#1a9641" : "#5b6b80", flex: "none", display: "flex", justifyContent: an ? "flex-end" : "flex-start" }}>
      <span style={{ width: 24, height: 24, borderRadius: "50%", background: "#fff" }} />
    </button>
  );
}

function Inhalt() {
  const [liste, setListe] = useState<Zeile[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [ziel, setZiel] = useState<"start" | "park">("start");
  const [suche, setSuche] = useState("");
  const [filter, setFilter] = useState<"alle" | "an" | "aus">("alle");
  const [meldung, setMeldung] = useState("");
  const [arbeitet, setArbeitet] = useState(false);

  const laden = useCallback(async () => {
    const { data, error } = await supabase.from(TABELLE).select("*").order("name").order("id");
    if (error) setMeldung(`Fehler beim Laden: ${error.message} (Wurde supabase/island-startplaetze.sql ausgeführt?)`);
    else setListe((data as Zeile[]) ?? []);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    laden();
  }, [laden]);

  const sichtbar = useMemo(() => {
    const q = suche.trim().toLowerCase();
    return liste.filter((z) => (filter === "alle" || z.aktiv === (filter === "an")) && (!q || z.name.toLowerCase().includes(q)));
  }, [liste, suche, filter]);
  const anzahlAn = liste.filter((z) => z.aktiv).length;

  async function schalten(ids: number[], aktiv: boolean) {
    if (!ids.length) return;
    setArbeitet(true);
    const { data, error } = await supabase.from(TABELLE).update({ aktiv, aktualisiert_am: new Date().toISOString() }).in("id", ids).select("id");
    setArbeitet(false);
    if (error) return setMeldung(`Fehler: ${error.message}`);
    const geaendert = new Set((data ?? []).map((d) => d.id as number));
    setListe((l) => l.map((z) => (geaendert.has(z.id) ? { ...z, aktiv } : z)));
    setMeldung(geaendert.size === 0 ? "Nichts geändert. Bitte neu anmelden." : `${geaendert.size === 1 ? "1 Startplatz" : `${geaendert.size} Startplätze`} ${aktiv ? "eingeschaltet" : "ausgeschaltet"} ✓`);
  }
  function alleSchalten(aktiv: boolean) {
    const ids = sichtbar.filter((z) => z.aktiv !== aktiv).map((z) => z.id);
    if (ids.length && confirm(`${ids.length} angezeigte Startplätze ${aktiv ? "einschalten" : "ausschalten"}?`)) schalten(ids, aktiv);
  }

  async function speichern() {
    if (!form) return;
    const lat = zahl(form.lat), lng = zahl(form.lng), pLat = zahl(form.park_lat), pLng = zahl(form.park_lng);
    if (!form.name.trim()) return setMeldung("Bitte einen Namen eingeben.");
    if (!imGebiet(lat, lng)) return setMeldung("Bitte eine Position in Island setzen.");
    if ((pLat != null || pLng != null) && !imGebiet(pLat, pLng)) return setMeldung("Die Parkplatz-Position ist unvollständig oder ausserhalb von Island.");
    if (!form.richtungen.length) return setMeldung("Bitte mindestens eine Windrichtung wählen.");
    const zahlen = { hoehe: ganz(form.hoehe), max_wind: ganz(form.max_wind), max_boe: ganz(form.max_boe) };
    if (Object.values(zahlen).some((z) => z != null && !Number.isFinite(z))) return setMeldung("Höhe und Windgrenzen müssen Zahlen sein.");
    const txt = (s: string) => s.trim() || null;
    const satz = {
      name: form.name.trim(), lat, lng, richtungen: [...form.richtungen].sort((a, b) => a - b), aktiv: form.aktiv,
      beschreibung: txt(form.beschreibung), beschreibung_en: txt(form.beschreibung_en), beschreibung_is: txt(form.beschreibung_is),
      schwierigkeit: txt(form.schwierigkeit), ...zahlen, zustieg: txt(form.zustieg), parkplatz: txt(form.parkplatz), park_lat: pLat, park_lng: pLng,
      landeplatz: txt(form.landeplatz), gefahren: txt(form.gefahren), bilder: form.bilder, geprueft_am: txt(form.geprueft_am), aktualisiert_am: new Date().toISOString(),
    };
    setArbeitet(true);
    const { data, error } = form.id ? await supabase.from(TABELLE).update(satz).eq("id", form.id).select("id") : await supabase.from(TABELLE).insert(satz).select("id");
    setArbeitet(false);
    if (error) return setMeldung(`Fehler: ${error.message}`);
    if (!data?.length) return setMeldung("Nicht gespeichert. Bitte neu anmelden.");
    setForm(null);
    setMeldung("Gespeichert ✓ (auf der Karte nach spätestens ein paar Minuten)");
    laden();
  }
  async function loeschen(f: Form) {
    if (!f.id || !confirm(`«${f.name}» endgültig löschen? Ausschalten genügt, um ihn auf der Karte zu verstecken.`)) return;
    const { error } = await supabase.from(TABELLE).delete().eq("id", f.id);
    if (error) return setMeldung(`Fehler: ${error.message}`);
    setForm(null);
    setMeldung("Gelöscht ✓");
    laden();
  }
  async function bilderHochladen(dateien: FileList | null) {
    if (!dateien?.length) return;
    setArbeitet(true);
    try {
      for (const d of Array.from(dateien)) {
        const url = await cloudinaryUpload(d);
        setForm((f) => (f ? { ...f, bilder: [...f.bilder, url] } : f));
      }
    } catch (e) {
      setMeldung(e instanceof Error ? e.message : "Upload fehlgeschlagen");
    }
    setArbeitet(false);
  }
  const positionSetzen = useCallback((lat: number, lng: number) => {
    const a = lat.toFixed(5), b = lng.toFixed(5);
    setForm((f) => (f ? (ziel === "start" ? { ...f, lat: a, lng: b } : { ...f, park_lat: a, park_lng: b }) : f));
  }, [ziel]);
  function gps() {
    if (!("geolocation" in navigator)) return setMeldung("GPS ist in diesem Browser nicht verfügbar.");
    setMeldung("Standort wird gesucht …");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (!imGebiet(p.coords.latitude, p.coords.longitude)) return setMeldung("Du bist ausserhalb von Island.");
        positionSetzen(p.coords.latitude, p.coords.longitude);
        setMeldung(`Position übernommen (auf ${Math.round(p.coords.accuracy)} m genau)`);
      },
      () => setMeldung("Standort nicht verfügbar oder nicht erlaubt."),
      { enableHighAccuracy: true, timeout: 20000 },
    );
  }

  const feld = (k: keyof Form) => ({ style: inp, value: form ? String(form[k] ?? "") : "", onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm((f) => (f ? { ...f, [k]: e.target.value } : f)) });
  const oeffnen = (f: Form) => { setZiel("start"); setMeldung(""); setForm(f); window.scrollTo({ top: 0 }); };
  const wahl = (aktiv: boolean) => knopf(aktiv ? "#2f78c6" : "#fff", aktiv ? "#fff" : "#111");
  const kLat = form ? zahl(ziel === "start" ? form.lat : form.park_lat) : null, kLng = form ? zahl(ziel === "start" ? form.lng : form.park_lng) : null;
  const gueltig = imGebiet(kLat, kLng);

  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "24px 16px 80px", color: "#fff" }}>
      <h1 style={{ fontSize: 26 }}>🪂 Startplätze Island</h1>
      <p style={{ color: "#aab", fontSize: 14 }}>{anzahlAn} von {liste.length} eingeschaltet. Ausgeschaltete Startplätze sind auf der Karte unsichtbar.</p>
      {meldung && <p role="status" style={{ background: "#1d3352", padding: 10, borderRadius: 8, position: "sticky", top: 70, zIndex: 5 }}>{meldung}</p>}

      {form ? (
        <div style={{ background: "#fff", color: "#111", borderRadius: 12, padding: 16, display: "grid", gap: 14, marginTop: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <strong>{form.aktiv ? "Eingeschaltet: auf der Karte sichtbar" : "Ausgeschaltet: auf der Karte unsichtbar"}</strong>
            <Schalter an={form.aktiv} name={form.name || "Startplatz"} gesperrt={false} onClick={() => setForm({ ...form, aktiv: !form.aktiv })} />
          </div>
          <label>Name<input {...feld("name")} /></label>

          <div role="group" aria-label="Fliegbar bei Wind aus">
            Fliegbar bei Wind aus
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(62px, 1fr))", gap: 6, marginTop: 4 }}>
              {RICHTUNGEN.de.map((r, i) => {
                const an = form.richtungen.includes(i);
                return <button key={r} type="button" aria-pressed={an} onClick={() => setForm({ ...form, richtungen: an ? form.richtungen.filter((x) => x !== i) : [...form.richtungen, i] })} style={{ ...knopf(an ? "#1a9641" : "#fff", an ? "#fff" : "#111"), padding: "8px 4px" }}>{r}</button>;
              })}
            </div>
          </div>

          <div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
              <button type="button" aria-pressed={ziel === "start"} style={wahl(ziel === "start")} onClick={() => setZiel("start")}>🪂 Startplatz setzen</button>
              <button type="button" aria-pressed={ziel === "park"} style={wahl(ziel === "park")} onClick={() => setZiel("park")}>🅿️ Parkplatz setzen</button>
              <button type="button" style={knopf("#fff", "#111")} onClick={gps}>📍 Mein Standort</button>
            </div>
            <PositionsKarte key={`${form.id ?? "neu"}-${ziel}`} lat={gueltig ? kLat : null} lng={gueltig ? kLng : null} onWahl={positionSetzen} />
            <small style={{ color: "#555" }}>Auf die Karte tippen oder den Punkt verschieben.</small>
          </div>
          <div style={spalten}>
            <label>Breite (Start)<input inputMode="text" {...feld("lat")} placeholder="64.15160" /></label>
            <label>Länge (Start)<input inputMode="text" {...feld("lng")} placeholder="-21.72730" /></label>
            <label>Breite (Parkplatz)<input inputMode="text" {...feld("park_lat")} /></label>
            <label>Länge (Parkplatz)<input inputMode="text" {...feld("park_lng")} /></label>
          </div>

          <label>Beschreibung (Deutsch)<textarea {...feld("beschreibung")} rows={4} /></label>
          <label>Beschreibung (Englisch)<textarea {...feld("beschreibung_en")} rows={3} /></label>
          <label>Beschreibung (Isländisch)<textarea {...feld("beschreibung_is")} rows={3} /></label>
          <label>⚠️ Gefahren<textarea {...feld("gefahren")} rows={2} /></label>
          <div style={spalten}>
            <label>Schwierigkeit
              <select {...feld("schwierigkeit")}><option value="">–</option><option value="leicht">leicht</option><option value="mittel">mittel</option><option value="schwer">schwer</option></select>
            </label>
            <label>Höhe (m ü. M.)<input inputMode="numeric" {...feld("hoehe")} /></label>
            <label>Max. Wind (km/h)<input inputMode="numeric" {...feld("max_wind")} placeholder="25" /></label>
            <label>Max. Böen (km/h)<input inputMode="numeric" {...feld("max_boe")} placeholder="36" /></label>
          </div>
          <label>Zustieg<textarea {...feld("zustieg")} rows={2} /></label>
          <label>Parkplatz<input {...feld("parkplatz")} /></label>
          <label>Landeplatz<textarea {...feld("landeplatz")} rows={2} /></label>
          <label>Zuletzt geprüft am<input type="date" {...feld("geprueft_am")} /></label>

          <label>Fotos<br /><input type="file" accept="image/*" multiple onChange={(e) => bilderHochladen(e.target.files)} /></label>
          {form.bilder.length > 0 && (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {form.bilder.map((b) => (
                <div key={b} style={{ display: "grid", gap: 4 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={b} alt="" style={{ width: 120, height: 84, objectFit: "cover", borderRadius: 8 }} />
                  <button type="button" onClick={() => setForm({ ...form, bilder: form.bilder.filter((x) => x !== b) })} style={{ ...knopf("#fff", "#c0392b"), padding: "4px 8px" }}>Entfernen</button>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button type="button" disabled={arbeitet} onClick={speichern} style={knopf("#2f8f5b")}>{arbeitet ? "Einen Moment …" : "Speichern"}</button>
            <button type="button" onClick={() => { setForm(null); setMeldung(""); }} style={knopf("#fff", "#111")}>Abbrechen</button>
            {form.id && <button type="button" onClick={() => loeschen(form)} style={{ ...knopf("#c0392b"), marginLeft: "auto" }}>Löschen</button>}
          </div>
        </div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
            <button type="button" onClick={() => oeffnen(leer())} style={knopf("#3355cc")}>+ Neuer Startplatz</button>
            <button type="button" disabled={arbeitet} onClick={() => alleSchalten(true)} style={knopf("#1a9641")}>Angezeigte einschalten</button>
            <button type="button" disabled={arbeitet} onClick={() => alleSchalten(false)} style={knopf("#5b6b80")}>Angezeigte ausschalten</button>
          </div>
          <input type="search" aria-label="Startplatz suchen" placeholder="Suchen …" value={suche} onChange={(e) => setSuche(e.target.value)} style={inp} />
          <div style={{ display: "flex", gap: 8, margin: "10px 0 14px" }}>
            {([["alle", "Alle"], ["an", "Eingeschaltet"], ["aus", "Ausgeschaltet"]] as const).map(([k, n]) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} style={wahl(filter === k)}>{n}</button>)}
          </div>
          <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 8 }}>
            {sichtbar.map((z) => (
              <li key={z.id} style={{ background: "rgba(255,255,255,0.08)", borderRadius: 10, padding: "10px 12px", display: "flex", gap: 12, alignItems: "center" }}>
                <Schalter an={z.aktiv} name={z.name} gesperrt={arbeitet} onClick={() => schalten([z.id], !z.aktiv)} />
                <span style={{ flex: 1, minWidth: 0, opacity: z.aktiv ? 1 : 0.55 }}>
                  <strong>{z.name}</strong><br />
                  <small style={{ color: "#aab" }}>{[z.richtungen.length === 16 ? "alle Richtungen" : z.richtungen.map((r) => RICHTUNGEN.de[r]).join(", "), z.beschreibung || z.beschreibung_en || z.beschreibung_is ? "📝" : null, z.bilder?.length ? `📷 ${z.bilder.length}` : null].filter(Boolean).join(" · ")}</small>
                </span>
                <button type="button" onClick={() => oeffnen(zuForm(z))} style={{ ...knopf("#fff", "#111"), padding: "7px 12px" }}>Bearbeiten</button>
              </li>
            ))}
          </ul>
          {liste.length > 0 && sichtbar.length === 0 && <p style={{ color: "#aab" }}>Kein Startplatz gefunden.</p>}
        </>
      )}
    </main>
  );
}

export default function StartplaetzeAdmin() {
  return (
    <PasswortSchutz>
      <Inhalt />
    </PasswortSchutz>
  );
}
