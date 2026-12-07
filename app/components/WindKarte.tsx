"use client";
// Karte mit gemessenem Wind (Pfeile) und Druckunterschieden (Linien) – Darstellung analog winds.mobi.
// Kartenbibliothek: MapLibre GL JS. Basiskarte: swisstopo (Pixelkarte grau). Daten: MeteoSchweiz + Windline (siehe /api/messwerte).
import { useEffect, useRef, useState } from "react";
import { GeoJSONSource, Map as MapLibreMap, Marker, NavigationControl, Popup } from "maplibre-gl";
import type { MapLayerMouseEvent, StyleSpecification } from "maplibre-gl";
import type { Feature, LineString } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";
import type { DruckDiff, MesswerteAntwort, Messung } from "../lib/messwerte";
import { BISE_OST, BISE_WEST, FOEHN_NORD, FOEHN_SUED, KARTEN_STATIONEN } from "../lib/messwerte";
import { NETZ_NAMEN } from "../lib/messnetz/typen";
import type { MessnetzAntwort, Station } from "../lib/messnetz/typen";
import type { NebelAntwort } from "../lib/nebel/typen";
import { AMPEL_FARBE, AMPEL_PUNKT, LEERE_ZONEN, zonenFeatures, type KartenZeit } from "../lib/nebel/darstellung";

const TEXT = "#1f3a5a";
const TEXT2 = "#5b7491";
const TEXT3 = "#8aa0b8";
const RAND = "#cfe0f2";
const BLAU = "#3a6ea5";
const GRUEN = "#2e9e5b";
const GELB = "#e0a100";
const ORANGE = "#e07b00";
const ROT = "#d64545";

type Ansicht = "interlaken" | "oberland" | "schweiz";
const ANSICHTEN: Record<Ansicht, { name: string; grenzen: [[number, number], [number, number]] }> = {
  interlaken: { name: "Interlaken", grenzen: [[46.645, 7.74], [46.735, 7.96]] },
  oberland: { name: "Berner Oberland", grenzen: [[46.45, 7.35], [46.95, 8.65]] },
  schweiz: { name: "Schweiz (Föhn/Bise)", grenzen: [[45.95, 5.95], [47.75, 9.55]] },
};
// Unter dieser Zoomstufe werden die vielen Oberland-Stationen ausgeblendet (sonst unlesbar)
const MIN_ZOOM_STATIONEN = 7;
const FIT_PADDING = { top: 24, left: 24, right: 40, bottom: 72 };
const grenzen = (g: [[number, number], [number, number]]): [[number, number], [number, number]] => [[g[0][1], g[0][0]], [g[1][1], g[1][0]]];

const RICHTUNGEN = ["N", "NNO", "NO", "ONO", "O", "OSO", "SO", "SSO", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const richtungText = (g: number | null) => (g == null ? "–" : RICHTUNGEN[Math.round((((g % 360) + 360) % 360) / 22.5) % 16]);
const rund = (v: number | null | undefined) => (v == null ? "–" : String(Math.round(v)));
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const vz = (d: number) => `${d > 0 ? "+" : d < 0 ? "−" : ""}${Math.abs(d).toFixed(1)}`;

function windFarbe(wind: number | null, boeen: number | null): string {
  if (wind == null) return TEXT3;
  const b = boeen ?? wind;
  if (wind > 25 || b > 38) return ROT;
  if (wind > 15 || b > 28) return GELB;
  return GRUEN;
}

function zeitLokal(iso: string | null): string {
  if (!iso) return "–";
  return new Date(iso).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zurich" });
}
function alterMin(iso: string | null): number | null {
  return iso ? Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)) : null;
}

function popupMessung(m: Messung): string {
  const alter = alterMin(m.zeit);
  const zeilen = [
    `<b>${esc(m.name)}</b>${m.hoehe != null ? ` <span style="color:${TEXT3}">· ${m.hoehe} m</span>` : ""}${m.rolle ? ` · ${esc(m.rolle)}` : ""}`,
    `Wind <b>${rund(m.wind)} km/h</b>, Böen ${rund(m.boeen)} · aus ${richtungText(m.richtung)}${m.richtung != null ? ` (${Math.round(m.richtung)}°)` : ""}`,
  ];
  const sonst = [m.temp != null ? `${m.temp.toFixed(1)} °C` : "", m.druck != null ? `${m.druck.toFixed(1)} hPa (${m.druckBasis})` : ""].filter(Boolean).join(" · ");
  if (sonst) zeilen.push(sonst);
  zeilen.push(`<span style="color:${TEXT3}">🕒 ${zeitLokal(m.zeit)} Uhr${alter != null ? ` · vor ${alter} Min.` : ""}</span>`);
  return zeilen.join("<br>");
}

// Popup einer Messnetz-Station: Wind, Temperatur und alle drei Druckwerte (berechnete mit *)
function popupNetz(s: Station): string {
  const alter = alterMin(s.zeit);
  const hpa = (v: number | null, name: "qfe" | "qnh" | "qff") => (v == null ? `${name.toUpperCase()} –` : `${name.toUpperCase()} <b>${v.toFixed(1)}</b>${s.berechnet.includes(name) ? "*" : ""}`);
  const zeilen = [
    `<b>${esc(s.name)}</b>${s.hoehe != null ? ` <span style="color:${TEXT3}">· ${Math.round(s.hoehe)} m</span>` : ""}`,
    `<span style="color:${TEXT3}">${esc(NETZ_NAMEN[s.netz])}</span>`,
    s.wind != null ? `Wind <b>${rund(s.wind)} km/h</b>, Böen ${rund(s.boeen)} · aus ${richtungText(s.richtung)}${s.richtung != null ? ` (${Math.round(s.richtung)}°)` : ""}` : `<span style="color:${TEXT3}">kein Wind gemessen</span>`,
  ];
  if (s.temp != null || s.feuchte != null) zeilen.push([s.temp != null ? `${s.temp.toFixed(1)} °C` : "", s.feuchte != null ? `${Math.round(s.feuchte)} % rel. Feuchte` : ""].filter(Boolean).join(" · "));
  if (s.druck.qfe != null || s.druck.qnh != null || s.druck.qff != null) {
    zeilen.push(`${hpa(s.druck.qfe, "qfe")} · ${hpa(s.druck.qnh, "qnh")} · ${hpa(s.druck.qff, "qff")} hPa`);
    if (s.berechnet.length) zeilen.push(`<span style="color:${TEXT3};font-size:11px">* berechnet, nicht gemessen</span>`);
  }
  zeilen.push(`<span style="color:${TEXT3}">🕒 ${zeitLokal(s.zeit)} Uhr${alter != null ? ` · vor ${alter} Min.` : ""}</span>`);
  return zeilen.join("<br>");
}

// Kompasswinkel auf der (Mercator-)Karte von A nach B, Grad im Uhrzeigersinn ab Norden
function peilung(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2));
  const dx = (b[1] - a[1]) * rad;
  const dy = merc(b[0]) - merc(a[0]);
  return (Math.atan2(dx, dy) / rad + 360) % 360;
}
const zwischen = (a: [number, number], b: [number, number], t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

type Paar = {
  kurz: string;
  titel: string;
  a: { name: string; pos: [number, number] };
  b: { name: string; pos: [number, number] };
  d: DruckDiff;
  farbe: (diff: number) => string;
  deutung: (diff: number) => string;
  versatz?: number; // Lage des Labels auf der Linie (0–1)
};

const foehnFarbe = (d: number) => (Math.abs(d) < 2 ? GRUEN : Math.abs(d) < 4 ? GELB : Math.abs(d) < 8 ? ORANGE : ROT);
const biseFarbe = (d: number) => (d < 0 ? TEXT2 : d < 2 ? GRUEN : d < 4 ? GELB : ORANGE);
const neutral = () => BLAU;

function paare(mess: MesswerteAntwort): Paar[] {
  const pos = (id: string, st: { lat: number; lng: number }): [number, number] => {
    const m = [...(mess.referenz ?? []), ...mess.stationen].find((x) => x.id === id);
    return m && m.lat != null && m.lng != null ? [m.lat, m.lng] : [st.lat, st.lng];
  };
  const k = (id: string) => KARTEN_STATIONEN.find((s) => s.id === id)!;
  const lugano = { name: FOEHN_SUED.name, pos: pos("LUG", FOEHN_SUED) };
  const kloten = { name: FOEHN_NORD.name, pos: pos("KLO", FOEHN_NORD) };
  const guett = { name: BISE_OST.name, pos: pos("GUT", BISE_OST) };
  const genf = { name: BISE_WEST.name, pos: pos("GVE", BISE_WEST) };
  const mer = { name: "Meiringen", pos: pos("MER", k("MER")) };
  const int = { name: "Interlaken", pos: pos("INT", k("INT")) };
  const grh = { name: "Grimsel", pos: pos("GRH", k("GRH")) };
  const alle: Paar[] = [
    {
      kurz: "Föhn", titel: "Föhn: Lugano − Zürich/Kloten", a: lugano, b: kloten, d: mess.foehn, farbe: foehnFarbe,
      deutung: (d) => (Math.abs(d) < 2 ? "kein Föhn" : `${d > 0 ? "Südföhn" : "Nordföhn"}${Math.abs(d) >= 4 ? " (Schwelle ±4 hPa überschritten)" : " möglich"}`),
    },
    {
      kurz: "Bise", titel: "Bise: Güttingen − Genf", a: guett, b: genf, d: mess.bise, farbe: biseFarbe,
      deutung: (d) => (d < 0 ? "Südwestlage, keine Bise" : d < 2 ? "keine Bise" : d < 4 ? "Bise wahrscheinlich" : "Bise-Situation"),
    },
    { kurz: "MER−INT", titel: "Meiringen − Interlaken", a: mer, b: int, d: mess.lokal?.meiringenInterlaken, farbe: neutral, deutung: () => "Haslital (keine anerkannte Schwelle)", versatz: 0.5 },
    { kurz: "GRH−MER", titel: "Grimsel − Meiringen", a: grh, b: mer, d: mess.lokal?.grimselMeiringen, farbe: neutral, deutung: () => "Grimsel nur QNH – auf die Veränderung achten", versatz: 0.5 },
    { kurz: "GRH−INT", titel: "Grimsel − Interlaken", a: grh, b: int, d: mess.lokal?.grimselInterlaken, farbe: neutral, deutung: () => "Grimsel nur QNH – auf die Veränderung achten", versatz: 0.35 },
  ] as Paar[];
  return alle.filter((p) => p.d && p.d.diff != null);
}

function popupPaar(p: Paar): string {
  const diff = p.d.diff as number;
  const tr = p.d.diffVor3h != null ? `<br>vor 3 h: ${vz(p.d.diffVor3h)} hPa` : "";
  return (
    `<b>${esc(p.titel)}</b><br><span style="font-size:18px;font-weight:800;color:${p.farbe(diff)}">${vz(diff)} hPa</span> ${esc(p.deutung(diff))}${tr}` +
    `<br><span style="color:${TEXT3}">Meeresdruck ${p.d.basis ?? ""} · 🕒 ${zeitLokal(p.d.zeit)} Uhr<br>Pfeil: von hohem zu tiefem Druck</span>`
  );
}

// ── Marker-Elemente (HTML) ────────────────────────────────────────────────
function stationElement(m: Messung, veraltet: boolean, ref: boolean): HTMLElement {
  const farbe = veraltet ? TEXT3 : windFarbe(m.wind, m.boeen);
  const ruhig = m.wind == null || m.wind < 1 || m.richtung == null;
  const pfeil = ruhig
    ? `<circle cx="22" cy="22" r="4.5" fill="#fff"/>`
    : `<g transform="rotate(${(m.richtung as number) + 180} 22 22)"><path d="M22 6 L31 32 L22 26 L13 32 Z" fill="#fff"/></g>`;
  const werte = `${rund(m.wind)}${m.boeen != null ? `/${rund(m.boeen)}` : ""}`;
  const el = document.createElement("div");
  el.className = "wk-m";
  el.setAttribute("role", "button");
  el.setAttribute("aria-label", `${m.name}: Wind ${rund(m.wind)} km/h`);
  el.style.zIndex = String(10 + Math.round(m.wind ?? 0) + (m.rolle ? 500 : 0));
  el.innerHTML =
    `<svg width="40" height="40" viewBox="0 0 44 44"><circle cx="22" cy="22" r="20" fill="${farbe}" stroke="#fff" stroke-width="2.5"/>${pfeil}</svg>` +
    `<div class="wk-w">${werte}</div>` +
    (ref && m.druck != null ? `<div class="wk-p">${m.druck.toFixed(0)} hPa</div>` : "") +
    (ref ? `<div class="wk-name">${esc(m.name)}</div>` : "");
  return el;
}

function pfeilElement(winkel: number, farbe: string): HTMLElement {
  const el = document.createElement("div");
  el.className = "wk-pfeil";
  el.innerHTML = `<svg width="22" height="22" viewBox="0 0 22 22" style="transform:rotate(${winkel}deg)"><path d="M11 2 L18 18 L11 14 L4 18 Z" fill="${farbe}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
  return el;
}

function labelElement(text: string, farbe: string): HTMLElement {
  const el = document.createElement("div");
  el.className = "wk-lblbox";
  el.innerHTML = `<div class="wk-lbl" style="border-color:${farbe};color:${farbe}">${esc(text)}</div>`;
  return el;
}

const STIL = `
.wk-m{width:40px;height:40px;cursor:pointer;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}
.wk-w{position:absolute;top:42px;left:50%;transform:translateX(-50%);background:#fff;border-radius:6px;padding:0 4px;font:700 11px/16px system-ui,sans-serif;color:${TEXT};white-space:nowrap}
.wk-p{position:absolute;top:60px;left:50%;transform:translateX(-50%);background:rgba(255,255,255,.85);border-radius:6px;padding:0 3px;font:600 9px/12px system-ui,sans-serif;color:${TEXT2};white-space:nowrap}
.wk-name{position:absolute;left:46px;top:8px;background:rgba(255,255,255,.9);padding:0 4px;font:700 11px/16px system-ui,sans-serif;color:${TEXT2};white-space:nowrap;border-radius:4px}
.wk-pfeil{width:22px;height:22px;pointer-events:none}
.wk-lblbox{width:0;height:0;cursor:pointer}
.wk-lbl{position:absolute;left:0;top:0;transform:translate(-50%,-50%);background:#fff;border:2px solid;border-radius:999px;padding:1px 7px;font:800 11px/16px system-ui,sans-serif;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,.25)}
.wk-karte .maplibregl-popup-content{font:12px/1.5 system-ui,sans-serif;color:${TEXT};padding:10px 12px;border-radius:10px}
`;

// ── Basiskarten ───────────────────────────────────────────────────────────
// Vektorkarten: OpenMapTiles-Schema, gehostet von OpenFreeMap (kostenlos, ohne API-Schlüssel).
// Quelle der Daten: © OpenStreetMap-Mitwirkende, © OpenMapTiles (Namensnennung steckt im Style).
type Basis = "liberty" | "positron" | "swisstopo";
const BASIS_NAMEN: Record<Basis, string> = { liberty: "Standard", positron: "Hell", swisstopo: "Topo (swisstopo)" };
const SWISSTOPO_STIL: StyleSpecification = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf", // für die Windzahlen der Messnetz-Ebene
  sources: {
    basis: {
      type: "raster",
      tiles: ["https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-grau/default/current/3857/{z}/{x}/{y}.jpeg"],
      tileSize: 256,
      maxzoom: 18,
      attribution: '© <a href="https://www.swisstopo.admin.ch" target="_blank" rel="noopener noreferrer">swisstopo</a>',
    },
  },
  layers: [{ id: "basis", type: "raster", source: "basis" }],
};
const stilFuer = (b: Basis): string | StyleSpecification => (b === "swisstopo" ? SWISSTOPO_STIL : `https://tiles.openfreemap.org/styles/${b}`);
const SPEICHER_BASIS = "vf_karte_basis";
const gespeicherteBasis = (): Basis => {
  try {
    const v = localStorage.getItem(SPEICHER_BASIS);
    if (v === "liberty" || v === "positron" || v === "swisstopo") return v;
  } catch {}
  return "liberty";
};

type LinienDaten = Feature<LineString, { farbe: string; popup: string; gruppe: string }>[];

// ── Messnetz als Kartenebene (schnell, auch mit hunderten Stationen) ─────────
const LEERE_DATEN: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

function pfeilBild(): ImageData | null {
  const c = document.createElement("canvas");
  c.width = 44;
  c.height = 44;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.moveTo(22, 6);
  ctx.lineTo(31, 32);
  ctx.lineTo(22, 26);
  ctx.lineTo(13, 32);
  ctx.closePath();
  ctx.fill();
  return ctx.getImageData(0, 0, 44, 44);
}

function netzFeatures(stationen: Station[], ausser: Set<string>): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (const s of stationen) {
    if (s.netz === "meteoschweiz" && ausser.has(s.extId)) continue; // Referenzstationen sind schon mit Namen auf der Karte
    const alter = alterMin(s.zeit);
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [s.lng, s.lat] },
      properties: {
        farbe: alter != null && alter > 90 ? TEXT3 : windFarbe(s.wind, s.boeen),
        ruhig: s.wind == null || s.wind < 1 || s.richtung == null,
        drehung: s.richtung == null ? 0 : (s.richtung + 180) % 360,
        zahl: s.wind == null ? "" : String(Math.round(s.wind)),
        wind: s.wind ?? 0,
        popup: popupNetz(s),
      },
    });
  }
  return { type: "FeatureCollection", features };
}

type Props = {
  mess: MesswerteAntwort | null; // null, solange die Messwerte noch laden
  messGeladen?: boolean; // Abruf der Messwerte abgeschlossen (auch bei Fehler) – für den Ladebalken
  version?: number; // zählt Aktualisierungen: Messnetz wird dann neu geladen
  nebel?: NebelAntwort | null; // Nebel-Vorschau: Ampelzonen je Region (optional)
};

// Gewichte der Ladeschritte im Ladebalken (Summe 1)
const GEWICHT = { karte: 0.2, mess: 0.2, netz: 0.45, kacheln: 0.15 };

export default function WindKarte({ mess, messGeladen = false, version = 0, nebel = null }: Props) {
  const huelle = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const karte = useRef<MapLibreMap | null>(null);
  const stationen = useRef<{ m: Marker; ref: boolean }[]>([]);
  const druckMarker = useRef<{ m: Marker; gross: boolean }[]>([]);
  const netzDaten = useRef<GeoJSON.FeatureCollection>(LEERE_DATEN);
  const zonenDaten = useRef<GeoJSON.FeatureCollection>(LEERE_ZONEN);
  const [zeigeNebel, setZeigeNebel] = useState(true);
  const [nebelZeit, setNebelZeit] = useState<KartenZeit>("jetzt");
  const [zeigeNetz, setZeigeNetz] = useState(true); // Messnetze sind standardmässig an und werden sofort vorgeladen
  const [netz, setNetz] = useState<MessnetzAntwort | null>(null);
  const [netzFehler, setNetzFehler] = useState("");
  const [ansicht, setAnsicht] = useState<Ansicht>("oberland");
  const [zeigeWind, setZeigeWind] = useState(true);
  const [zeigeDruck, setZeigeDruck] = useState(true);
  const [beruehrung, setBeruehrung] = useState(false);
  const [bereit, setBereit] = useState(false);
  const [zoomAktiv, setZoomAktiv] = useState(false);
  const [basis, setBasis] = useState<Basis>("liberty");
  const [basisHinweis, setBasisHinweis] = useState("");
  const angewendet = useRef<Basis>("liberty"); // aktuell geladene Basiskarte
  const linien = useRef<LinienDaten>([]);
  const stilGeladen = useRef(false);
  const kachelFehler = useRef(0);
  const druckSichtbar = useRef(true);
  const [kachelnFertig, setKachelnFertig] = useState(false); // Karte hat zum ersten Mal fertig gezeichnet
  const [kriech, setKriech] = useState(0); // 0…1: sanft anwachsender Anteil, solange etwas noch lädt
  const [balkenSichtbar, setBalkenSichtbar] = useState(true);
  const [vollbild, setVollbild] = useState(false);
  const nativVollbild = useRef(false);
  const vollbildRef = useRef(false);

  // Karte anlegen
  useEffect(() => {
    if (!box.current) return;
    // Touch-Geräte: Seite soll weiter scrollbar bleiben → Karte nur mit zwei Fingern bewegen.
    // Mit Maus: Mausrad zoomt direkt.
    const touch = window.matchMedia("(pointer: coarse)").matches;
    setBeruehrung(touch);
    const start = gespeicherteBasis();
    angewendet.current = start;
    setBasis(start);
    const map = new MapLibreMap({
      container: box.current,
      style: stilFuer(start),
      bounds: grenzen(ANSICHTEN.oberland.grenzen),
      fitBoundsOptions: { padding: FIT_PADDING, animate: false },
      minZoom: 5,
      maxZoom: 15.5,
      dragRotate: false,
      pitchWithRotate: false,
      cooperativeGestures: touch,
      locale: {
        "CooperativeGesturesHandler.MobileHelpText": "Mit zwei Fingern verschieben und zoomen",
        "CooperativeGesturesHandler.WindowsHelpText": "Strg + Mausrad zum Zoomen",
        "CooperativeGesturesHandler.MacHelpText": "⌘ + Mausrad zum Zoomen",
      },
      attributionControl: { compact: true },
    });
    map.touchZoomRotate.disableRotation();
    map.scrollZoom.setWheelZoomRate(1 / 200); // Mausrad etwas flotter als Standard
    let handlerEntfernen = () => {};
    if (!touch) {
      // Mausrad scrollt zuerst die Seite. Erst nach einem Klick in die Karte zoomt das Mausrad die Karte,
      // beim Verlassen der Karte scrollt wieder die Seite.
      map.scrollZoom.disable();
      const el = map.getContainer();
      const an = () => {
        map.scrollZoom.enable();
        setZoomAktiv(true);
      };
      const aus = () => {
        if (vollbildRef.current) return; // im Vollbild darf das Mausrad immer zoomen
        map.scrollZoom.disable();
        setZoomAktiv(false);
      };
      el.addEventListener("mousedown", an);
      el.addEventListener("mouseleave", aus);
      handlerEntfernen = () => {
        el.removeEventListener("mousedown", an);
        el.removeEventListener("mouseleave", aus);
      };
    }
    map.addControl(new NavigationControl({ showCompass: false }), "top-left");

    // Klick-Handler der Linien: einmalig registrieren (gelten pro Ebenen-Name auch nach Style-Wechsel)
    const klickLinien = (id: string) => {
      map.on("click", `${id}-hit`, (e: MapLayerMouseEvent) => {
        const f = e.features?.[0];
        if (f) new Popup({ offset: 8, maxWidth: "260px" }).setLngLat(e.lngLat).setHTML(String(f.properties?.popup ?? "")).addTo(map);
      });
      map.on("mouseenter", `${id}-hit`, () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", `${id}-hit`, () => (map.getCanvas().style.cursor = ""));
    };
    klickLinien("druck-gross");
    klickLinien("druck-lokal");
    map.on("click", "netz-kreis", (e: MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (f) new Popup({ offset: 10, maxWidth: "280px" }).setLngLat(e.lngLat).setHTML(String(f.properties?.popup ?? "")).addTo(map);
    });
    map.on("mouseenter", "netz-kreis", () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", "netz-kreis", () => (map.getCanvas().style.cursor = ""));

    // Fällt die Vektorkarte aus (Server nicht erreichbar), automatisch auf swisstopo wechseln
    // Auch Kachelfehler zählen (Server gesperrt, Werbeblocker, Netzwerkfilter): nach 3 Fehlern wechselt die Karte auf swisstopo
    // und zeigt die Fehlermeldung an, damit man die Ursache sieht.
    map.on("error", (e: { error?: { message?: string }; sourceId?: string }) => {
      if (angewendet.current === "swisstopo") return;
      const tile = e.sourceId === "openmaptiles";
      if (tile) kachelFehler.current += 1;
      if (!stilGeladen.current || kachelFehler.current >= 3) {
        angewendet.current = "swisstopo";
        stilGeladen.current = false;
        setBasis("swisstopo");
        const grund = (e.error?.message ?? "").slice(0, 120);
        setBasisHinweis(`Vektorkarte (Standard/Hell) lädt nicht${grund ? ` – ${grund}` : ""}. swisstopo-Karte wird angezeigt.`);
        map.setStyle(SWISSTOPO_STIL, { diff: false });
      }
    });

    // Bei jedem (neuen) Style: Druck-Linien wieder anlegen
    map.on("style.load", () => {
      stilGeladen.current = true;
      if (!map.getSource("druck")) map.addSource("druck", { type: "geojson", data: { type: "FeatureCollection", features: linien.current } });
      const linie = (id: string, filter: "gross" | "lokal") => {
        const zoomGrenze = filter === "gross" ? { maxzoom: MIN_ZOOM_STATIONEN } : { minzoom: MIN_ZOOM_STATIONEN };
        map.addLayer({
          id, type: "line", source: "druck", filter: ["==", ["get", "gruppe"], filter], ...zoomGrenze,
          layout: { "line-cap": "round" },
          paint: { "line-color": ["get", "farbe"], "line-width": 3, "line-opacity": 0.85, "line-dasharray": [2.5, 2] },
        });
        // unsichtbare, breite Linie als Klickfläche
        map.addLayer({
          id: `${id}-hit`, type: "line", source: "druck", filter: ["==", ["get", "gruppe"], filter], ...zoomGrenze,
          paint: { "line-color": "#000", "line-width": 18, "line-opacity": 0 },
        });
      };
      linie("druck-gross", "gross");
      linie("druck-lokal", "lokal");
      for (const id of ["druck-gross", "druck-gross-hit", "druck-lokal", "druck-lokal-hit"]) {
        map.setLayoutProperty(id, "visibility", druckSichtbar.current ? "visible" : "none");
      }
      // Nebel-Ampelzonen (unter den Messnetz-Ebenen)
      if (!map.getSource("nebel")) map.addSource("nebel", { type: "geojson", data: zonenDaten.current });
      map.addLayer({ id: "nebel-flaeche", type: "fill", source: "nebel", paint: { "fill-color": ["get", "farbe"], "fill-opacity": 0.26 } });
      map.addLayer({ id: "nebel-rand", type: "line", source: "nebel", paint: { "line-color": ["get", "farbe"], "line-width": 2.5, "line-opacity": 0.9 } });
      map.addLayer({
        id: "nebel-text", type: "symbol", source: "nebel",
        layout: { "text-field": ["get", "beschriftung"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-allow-overlap": false },
        paint: { "text-color": TEXT, "text-halo-color": "#fff", "text-halo-width": 1.8 },
      });
      // Messnetz-Ebenen (nach jedem Stilwechsel neu anlegen)
      if (!map.getSource("netz")) map.addSource("netz", { type: "geojson", data: netzDaten.current });
      if (!map.hasImage("netz-pfeil")) {
        const bild = pfeilBild();
        if (bild) map.addImage("netz-pfeil", bild);
      }
      map.addLayer({
        id: "netz-kreis", type: "circle", source: "netz",
        paint: {
          "circle-color": ["get", "farbe"], "circle-stroke-color": "#fff", "circle-stroke-width": 1.5,
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 3.5, 8, 6.5, 11, 11],
        },
      });
      map.addLayer({
        id: "netz-pfeil", type: "symbol", source: "netz", filter: ["!", ["get", "ruhig"]],
        layout: {
          "icon-image": "netz-pfeil", "icon-rotate": ["get", "drehung"], "icon-rotation-alignment": "map", "icon-allow-overlap": true, "icon-ignore-placement": true,
          "icon-size": ["interpolate", ["linear"], ["zoom"], 5, 0.14, 8, 0.28, 11, 0.5],
        },
      });
      map.addLayer({
        id: "netz-zahl", type: "symbol", source: "netz", minzoom: 9, filter: ["!=", ["get", "zahl"], ""],
        layout: { "text-field": ["get", "zahl"], "text-font": ["Noto Sans Bold"], "text-size": 11, "text-offset": [0, 1.7], "text-anchor": "top", "symbol-sort-key": ["-", 0, ["get", "wind"]] },
        paint: { "text-color": TEXT, "text-halo-color": "#fff", "text-halo-width": 1.6 },
      });
      setBereit(true);
    });
    // Erstes vollständiges Zeichnen (Kacheln geladen) → Ladebalken kann abschliessen
    map.once("idle", () => setKachelnFertig(true));
    // Kartengrösse folgt dem Container (Vollbild, Fenstergrösse)
    let beobachter: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      beobachter = new ResizeObserver(() => map.resize());
      beobachter.observe(box.current);
    }
    karte.current = map;
    return () => {
      beobachter?.disconnect();
      handlerEntfernen();
      setZoomAktiv(false);
      map.remove();
      karte.current = null;
      stationen.current = [];
      druckMarker.current = [];
      setBereit(false);
    };
  }, []);

  // Basiskarte wechseln
  useEffect(() => {
    const map = karte.current;
    if (!bereit || !map || angewendet.current === basis) return;
    angewendet.current = basis;
    stilGeladen.current = false;
    kachelFehler.current = 0;
    setBasisHinweis("");
    try {
      localStorage.setItem(SPEICHER_BASIS, basis);
    } catch {}
    map.setStyle(stilFuer(basis), { diff: false });
  }, [basis, bereit]);

  // Ansicht wechseln
  useEffect(() => {
    if (bereit && karte.current) karte.current.fitBounds(grenzen(ANSICHTEN[ansicht].grenzen), { padding: FIT_PADDING, animate: false });
  }, [ansicht, bereit]);

  // Daten zeichnen
  useEffect(() => {
    const map = karte.current;
    if (!bereit || !map || !mess) return;
    stationen.current.forEach((x) => x.m.remove());
    druckMarker.current.forEach((x) => x.m.remove());
    stationen.current = [];
    druckMarker.current = [];

    const popup = (html: string) => new Popup({ offset: 22, maxWidth: "260px" }).setHTML(html);
    const stationMarker = (m: Messung, ref: boolean) => {
      if (m.lat == null || m.lng == null) return;
      const alter = alterMin(m.zeit);
      const marker = new Marker({ element: stationElement(m, alter != null && alter > 60, ref), anchor: "center" })
        .setLngLat([m.lng, m.lat])
        .setPopup(popup(popupMessung(m)))
        .addTo(map);
      stationen.current.push({ m: marker, ref });
    };
    [...(mess.stationen ?? []), ...(mess.windline ?? [])].forEach((m) => stationMarker(m, false));
    (mess.referenz ?? []).forEach((m) => stationMarker(m, true));

    const features: LinienDaten = [];
    paare(mess).forEach((p) => {
      const diff = p.d.diff as number;
      const farbe = p.farbe(diff);
      const gross = p.kurz === "Föhn" || p.kurz === "Bise";
      const html = popupPaar(p);
      const ll = (pos: [number, number]): [number, number] => [pos[1], pos[0]]; // [lat,lng] → [lng,lat]
      features.push({
        type: "Feature",
        properties: { farbe, popup: html, gruppe: gross ? "gross" : "lokal" },
        geometry: { type: "LineString", coordinates: [ll(p.a.pos), ll(p.b.pos)] },
      });
      if (diff !== 0) {
        const [hoch, tief] = diff >= 0 ? [p.a.pos, p.b.pos] : [p.b.pos, p.a.pos];
        const mk = new Marker({ element: pfeilElement(peilung(hoch, tief), farbe), anchor: "center" })
          .setLngLat(ll(zwischen(hoch, tief, 0.7)))
          .addTo(map);
        druckMarker.current.push({ m: mk, gross });
      }
      const lbl = new Marker({ element: labelElement(`${p.kurz} ${vz(diff)}`, farbe), anchor: "center" })
        .setLngLat(ll(zwischen(p.a.pos, p.b.pos, p.versatz ?? 0.45)))
        .setPopup(popup(html))
        .addTo(map);
      lbl.getElement().style.zIndex = "800";
      druckMarker.current.push({ m: lbl, gross });
    });
    linien.current = features;
    (map.getSource("druck") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features });
  }, [mess, bereit]);

  // Messnetz-Daten sofort beim Start vorladen (auch wenn die Ebene ausgeschaltet ist) und bei jeder Aktualisierung erneuern
  useEffect(() => {
    let abgebrochen = false;
    fetch("/api/messnetz", typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? { signal: AbortSignal.timeout(25000) } : undefined)
      .then((r) => (r.ok ? (r.json() as Promise<MessnetzAntwort>) : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d) => {
        if (abgebrochen) return;
        setNetz(d);
        setNetzFehler("");
      })
      .catch((e: unknown) => {
        if (!abgebrochen) setNetzFehler(e instanceof Error ? e.message : "Fehler");
      });
    return () => {
      abgebrochen = true;
    };
  }, [version]);

  // Nebel-Ampelzonen in die Kartenebene schreiben
  useEffect(() => {
    const map = karte.current;
    if (!bereit || !map) return;
    zonenDaten.current = zeigeNebel && nebel ? zonenFeatures(nebel.regionen, nebelZeit) : LEERE_ZONEN;
    (map.getSource("nebel") as GeoJSONSource | undefined)?.setData(zonenDaten.current);
  }, [nebel, zeigeNebel, nebelZeit, bereit]);

  // Messnetz-Daten in die Kartenebene schreiben
  useEffect(() => {
    const map = karte.current;
    if (!bereit || !map) return;
    const ref = new Set((mess?.referenz ?? []).map((r) => r.id));
    netzDaten.current = zeigeNetz && netz ? netzFeatures(netz.stationen, ref) : LEERE_DATEN;
    (map.getSource("netz") as GeoJSONSource | undefined)?.setData(netzDaten.current);
  }, [netz, zeigeNetz, bereit, mess]);

  // Ebenen ein-/ausschalten (Wind, Druck, Zoomstufe)
  useEffect(() => {
    const map = karte.current;
    if (!bereit || !map) return;
    const netzAktiv = zeigeNetz && !!netz; // erst wenn die Messnetz-Daten da sind, ersetzen sie die Einzelmarker
    const sync = () => {
      const nah = map.getZoom() >= MIN_ZOOM_STATIONEN;
      stationen.current.forEach(({ m, ref }) => {
        // Ist das Messnetz an, ersetzt es die einzelnen MeteoSchweiz-/Windline-Marker (Referenzstationen bleiben)
        m.getElement().style.display = zeigeWind && (ref || (nah && !netzAktiv)) ? "" : "none";
      });
      // Föhn/Bise (großräumig) nur bei weitem Ausschnitt, Haslital-Differenzen nur bei nahem Ausschnitt
      druckMarker.current.forEach(({ m, gross }) => {
        m.getElement().style.display = zeigeDruck && (gross ? !nah : nah) ? "" : "none";
      });
    };
    sync();
    druckSichtbar.current = zeigeDruck;
    for (const id of ["druck-gross", "druck-gross-hit", "druck-lokal", "druck-lokal-hit"]) {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", zeigeDruck ? "visible" : "none");
    }
    map.on("zoom", sync);
    return () => {
      map.off("zoom", sync);
    };
  }, [zeigeWind, zeigeDruck, zeigeNetz, netz, bereit, mess]);

  // ── Ladebalken ──────────────────────────────────────────────────────────
  const schritte = {
    karte: bereit,
    mess: !!mess || messGeladen,
    netz: !!netz || !!netzFehler,
    kacheln: kachelnFertig,
  };
  const alleFertig = schritte.karte && schritte.mess && schritte.netz && schritte.kacheln;
  const fertigGewicht = (Object.keys(GEWICHT) as (keyof typeof GEWICHT)[]).reduce((a, k) => a + (schritte[k] ? GEWICHT[k] : 0), 0);
  // Solange etwas lädt, wächst der Balken sanft weiter (höchstens 85 % des noch offenen Teils)
  const prozent = alleFertig ? 100 : Math.min(97, Math.round((fertigGewicht + (1 - fertigGewicht) * 0.85 * kriech) * 100));

  useEffect(() => {
    if (alleFertig) return;
    const t0 = Date.now();
    const t = setInterval(() => {
      const dauer = Date.now() - t0;
      setKriech(1 - Math.exp(-dauer / 6000));
      if (dauer > 20000) setKachelnFertig(true); // Sicherung: Balken bleibt nicht ewig stehen
    }, 250);
    return () => clearInterval(t);
  }, [alleFertig]);

  useEffect(() => {
    if (!alleFertig) return;
    const t = setTimeout(() => setBalkenSichtbar(false), 900);
    return () => clearTimeout(t);
  }, [alleFertig]);

  // ── Vollbild ────────────────────────────────────────────────────────────
  // Natives Vollbild (Desktop, Android, iPad); auf dem iPhone fehlt es für Elemente → dort füllt die Karte per CSS das ganze Fenster.
  const vollbildEin = async () => {
    const el = huelle.current;
    if (!el) return;
    vollbildRef.current = true;
    setVollbild(true);
    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: "hide" });
        nativVollbild.current = true;
      }
    } catch {
      nativVollbild.current = false; // Fenster-Vollbild per CSS bleibt aktiv
    }
  };
  const vollbildAus = async () => {
    vollbildRef.current = false;
    setVollbild(false);
    try {
      if (nativVollbild.current && document.fullscreenElement) await document.exitFullscreen();
    } catch {}
    nativVollbild.current = false;
  };

  useEffect(() => {
    // Esc im nativen Vollbild: Browser beendet es selbst → Zustand nachziehen
    const bei = () => {
      if (!document.fullscreenElement && nativVollbild.current) {
        nativVollbild.current = false;
        vollbildRef.current = false;
        setVollbild(false);
      }
    };
    document.addEventListener("fullscreenchange", bei);
    return () => document.removeEventListener("fullscreenchange", bei);
  }, []);

  useEffect(() => {
    if (!vollbild) return;
    // Pseudo-Vollbild: Esc beendet, Seite dahinter scrollt nicht
    const taste = (e: KeyboardEvent) => {
      if (e.key === "Escape") void vollbildAus();
    };
    document.addEventListener("keydown", taste);
    const vorher = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", taste);
      document.body.style.overflow = vorher;
    };
  }, [vollbild]);

  // Gesten: im Vollbild zoomt das Mausrad direkt und ein Finger verschiebt die Karte
  useEffect(() => {
    const map = karte.current;
    if (!bereit || !map) return;
    if (vollbild) {
      map.scrollZoom.enable();
      map.cooperativeGestures?.disable();
    } else {
      if (beruehrung) map.cooperativeGestures?.enable();
      else map.scrollZoom.disable();
    }
    const id = requestAnimationFrame(() => map.resize());
    return () => cancelAnimationFrame(id);
  }, [vollbild, bereit, beruehrung]);

  const knopf = (aktiv: boolean): React.CSSProperties => ({
    border: `1px solid ${aktiv ? BLAU : RAND}`, background: aktiv ? BLAU : "#fff", color: aktiv ? "#fff" : BLAU,
    borderRadius: 999, padding: "3px 11px", fontSize: 12, fontWeight: 700, cursor: "pointer",
  });

  const hGross = !vollbild;
  const huelleStil: React.CSSProperties = vollbild
    ? { position: "fixed", inset: 0, zIndex: 2147483000, background: "#f4f9ff", padding: 10, display: "flex", flexDirection: "column", width: "100%", height: "100%", boxSizing: "border-box" }
    : { marginBottom: 16 };

  return (
    <div ref={huelle} style={huelleStil} className="wk-huelle">
      <style>{STIL}</style>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: TEXT2, letterSpacing: 0.6 }}>🗺 WINDKARTE · ALLE MESSNETZE</div>
        <button
          onClick={() => void (vollbild ? vollbildAus() : vollbildEin())}
          aria-pressed={vollbild}
          style={{ ...knopf(vollbild), padding: "4px 12px" }}
          title={vollbild ? "Vollbild beenden (Esc)" : "Karte im Vollbild anzeigen"}
        >
          {vollbild ? "✕ Vollbild beenden" : "⛶ Vollbild"}
        </button>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8, alignItems: "center" }}>
        {(Object.keys(ANSICHTEN) as Ansicht[]).map((a) => (
          <button key={a} onClick={() => setAnsicht(a)} style={knopf(ansicht === a)} aria-pressed={ansicht === a}>
            {ANSICHTEN[a].name}
          </button>
        ))}
        <span style={{ width: 8 }} />
        <button onClick={() => setZeigeWind((v) => !v)} style={knopf(zeigeWind)} aria-pressed={zeigeWind}>💨 Wind</button>
        <button onClick={() => setZeigeDruck((v) => !v)} style={knopf(zeigeDruck)} aria-pressed={zeigeDruck}>🧭 Druckunterschiede</button>
        <button onClick={() => setZeigeNetz((v) => !v)} style={knopf(zeigeNetz)} aria-pressed={zeigeNetz} title="Alle Schweizer Messnetze: Wind, Temperatur, QFE/QNH/QFF">🌐 Alle Messnetze</button>
        {nebel && (
          <>
            <button onClick={() => setZeigeNebel((v) => !v)} style={knopf(zeigeNebel)} aria-pressed={zeigeNebel} title="Nebel-Ampel je Region (Webcams, Stationen, Modell)">🌫 Nebel-Ampel</button>
            {zeigeNebel && (
              <>
                <button onClick={() => setNebelZeit("jetzt")} style={knopf(nebelZeit === "jetzt")} aria-pressed={nebelZeit === "jetzt"}>Jetzt</button>
                <button onClick={() => setNebelZeit("morgen")} style={knopf(nebelZeit === "morgen")} aria-pressed={nebelZeit === "morgen"} title="Schlimmster Wert von Nacht und Morgen">Nacht/Morgen</button>
              </>
            )}
          </>
        )}
        <span style={{ width: 8 }} />
        <span style={{ fontSize: 11, color: TEXT2, fontWeight: 700 }}>Basiskarte:</span>
        {(Object.keys(BASIS_NAMEN) as Basis[]).map((b) => (
          <button key={b} onClick={() => setBasis(b)} style={knopf(basis === b)} aria-pressed={basis === b}>
            {BASIS_NAMEN[b]}
          </button>
        ))}
      </div>
      {basisHinweis && <div style={{ fontSize: 11, color: ORANGE, marginBottom: 6 }}>{basisHinweis}</div>}
      <div
        style={{
          position: "relative", zIndex: 0, isolation: "isolate", borderRadius: 14, overflow: "hidden", border: `1px solid ${zoomAktiv ? BLAU : RAND}`,
          ...(vollbild ? { flex: 1, minHeight: 0 } : {}),
        }}
        className="wk-karte"
      >
        <div
          ref={box}
          style={hGross ? { height: 380, width: "100%", background: "#e8eef5" } : { position: "absolute", inset: 0, background: "#e8eef5" }}
          role="application"
          aria-label="Karte mit Wind und Druckunterschieden"
        />
        {!beruehrung && !vollbild && (
          <div style={{ position: "absolute", left: 8, bottom: 8, zIndex: 2, pointerEvents: "none", background: "rgba(255,255,255,0.9)", borderRadius: 999, padding: "2px 10px", fontSize: 10, color: TEXT2 }}>
            {zoomAktiv ? "🖱 Mausrad zoomt die Karte" : "🖱 Klicken, dann zoomt das Mausrad"}
          </div>
        )}
        {balkenSichtbar && (
          <div
            role="progressbar"
            aria-label="Karte und Messnetze werden geladen"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={prozent}
            style={{
              position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", zIndex: 5, width: "min(86%, 340px)", boxSizing: "border-box",
              background: "rgba(255,255,255,0.96)", border: `1px solid ${RAND}`, borderRadius: 14, padding: "10px 14px", boxShadow: "0 4px 18px rgba(58,110,165,0.18)",
              opacity: alleFertig ? 0 : 1, transition: "opacity 0.7s ease", pointerEvents: "none",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 800, color: TEXT, marginBottom: 6 }}>
              <span>{alleFertig ? "Fertig" : "Karte und Messnetze werden geladen …"}</span>
              <span>{prozent} %</span>
            </div>
            <div style={{ height: 8, borderRadius: 999, background: "#e3edf8", overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${prozent}%`, background: BLAU, borderRadius: 999, transition: "width 0.4s ease" }} />
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 12px", marginTop: 7, fontSize: 11, color: TEXT2 }}>
              <span>{schritte.karte ? "✓" : "…"} Basiskarte</span>
              <span>{schritte.mess ? "✓" : "…"} Messwerte</span>
              <span>{schritte.netz ? (netzFehler ? "⚠" : "✓") : "…"} Messnetze</span>
              <span>{schritte.kacheln ? "✓" : "…"} Kacheln</span>
            </div>
          </div>
        )}
      </div>
      {nebel && zeigeNebel && (
        <div style={{ fontSize: 11, color: TEXT2, margin: "6px 0 0", display: "flex", flexWrap: "wrap", gap: 10 }}>
          {nebel.regionen.map((r) => {
            const a = nebelZeit === "jetzt" ? r.ampelJetzt : r.ampelMorgen;
            return (
              <span key={r.id} style={{ color: AMPEL_FARBE[a], fontWeight: 700 }}>
                {AMPEL_PUNKT[a]} {r.name}
              </span>
            );
          })}
          <span style={{ color: TEXT3 }}>· Nebel-Ampel: Details unten bei «Nebel-Vorschau»</span>
        </div>
      )}
      {zeigeNetz && (
        <div style={{ fontSize: 11, color: netzFehler ? ORANGE : TEXT2, margin: "6px 0 0", lineHeight: 1.5 }}>
          {netzFehler
            ? `Messnetz nicht erreichbar (${netzFehler}).`
            : !netz
              ? "Messnetz wird geladen …"
              : `${netz.stationen.length} Stationen: ${netz.netze.map((n) => `${NETZ_NAMEN[n.netz as keyof typeof NETZ_NAMEN] ?? n.netz} ${n.ok ? n.anzahl : "nicht erreichbar"}`).join(", ")}.`}
        </div>
      )}
      {!vollbild && (
      <div style={{ fontSize: 10, color: TEXT3, lineHeight: 1.5, marginTop: 6 }}>
        Pfeil = Windrichtung (wohin der Wind weht), Zahl = Wind/Böen in km/h; grün ≤ 15, gelb 15–25, rot &gt; 25 km/h, grau = Messung älter als 1 Std.
        Gestrichelte Linien = Druckunterschied in hPa, der Pfeil zeigt vom hohen zum tiefen Druck (Föhn: Lugano − Zürich, Bise: Güttingen − Genf).
        {" "}Je nach Ausschnitt sieht man die Oberland-Stationen samt Haslital-Druckunterschieden (Interlaken, Oberland) oder Föhn und Bise (Schweiz).
        {" "}Zoom mit +/−, nach einem Klick in die Karte auch mit dem Mausrad (davor scrollt das Mausrad die Seite), auf dem Handy mit zwei Fingern. Klicke auf eine Station oder Linie für Details. Basiskarte: OpenFreeMap mit OpenMapTiles-Vektordaten © OpenStreetMap-Mitwirkende bzw. swisstopo.
        {beruehrung ? " Auf dem Handy: mit zwei Fingern verschieben und zoomen." : ""}
        {zeigeNetz && (
          <>
            {" "}Messnetze: Daten von MeteoSchweiz (SwissMetNet), SLF (IMIS){netz?.netze.some((n) => n.netz === "windline" && n.ok) ? ", Windline" : ""}
            {netz?.netze.some((n) => n.netz === "openwindmap" && n.ok) ? ", OpenWindMap (https://openwindmap.org, Mitwirkende des Windnetzes)" : ""}
            {netz?.netze.some((n) => n.netz === "windsmobi" && n.ok) ? ", Holfuy/PDCS u. a. via winds.mobi" : ""}. Druck: QFE = an der Station, QNH/QFF = auf Meereshöhe reduziert; * = berechnet statt gemessen. Messnetz-Stationen sind kleiner dargestellt, die Windzahl erscheint beim Hineinzoomen.
          </>
        )}
      </div>
      )}
    </div>
  );
}
