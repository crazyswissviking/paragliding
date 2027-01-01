"use client";
// Flugwind-Karte Island: animierte Windpartikel (Open-Meteo Raster, 7 Tage), Wetterstationen (Vegagerðin, Veðurstofa Íslands) mit Windpfeilen und Webcams (Vegagerðin).
// Kartenbibliothek: MapLibre GL JS; Basiskarte: OpenFreeMap (OpenStreetMap-Daten).
import { istStark, nordlichtStufen } from "../../lib/island/nordlicht";
import { useCallback, useEffect, useRef, useState } from "react";
import { AttributionControl, GeoJSONSource, Map as MapLibreMap, Marker, NavigationControl, Point, Popup } from "maplibre-gl";
import type { CanvasSource, MapGeoJSONFeature, MapMouseEvent, StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Station, WindRaster, RegenRaster, Webcam, StationsPrognose, OrtePrognose, Warnung, Erdbeben } from "../../lib/island/daten";
import { wetterSymbol, type StundenWetter } from "../../lib/island/wettersymbol";
import { druckElement, ortElement, startplatzBild, symbolElement, vulkanBild } from "./symbole";
import { distanzKm, grenzen, STARTPLAETZE, startStatus, type Startplatz, type WindWert } from "../../lib/island/startplaetze";
import Warndreiecke from "./Warndreiecke";
import Meteogramm from "./Meteogramm";
import { STRASSEN_FARBEN, STRASSEN_RAENDER, useNachtEbene, useSatellitEbene, useStrassenEbene, useWolkenEbene, WOLKEN_LEGENDE, wolkenFarbe } from "./ebenen";
import type { KartenEinstellungen } from "../../lib/island/einstellungen";
import Wetterkarten from "./Wetterkarten";
import { anordnungZuruecksetzen, Griff, verschiebbar } from "./verschieben";
import { iconZeile } from "./iconZeile";
import { GANZ_ISLAND, REGIONEN, regionBei, regionZoom, regionenFlaechen, regionenNamen } from "../../lib/island/regionen";
import { aufSchritt, indexBei, istNacht, mondPhase, SCHRITTE_PRO_STUNDE, wertBei, zeitBei } from "../../lib/island/zeit";
import { indexMap, mitPrognose, verlauf, type StationAnzeige, type Verlauf } from "../../lib/island/prognose";
import { REGEN_LEGENDE, regenBei, regenFarbe } from "../../lib/island/regen";
import { DRUCK_GITTER, druckZentren, grosswindBei, type DruckRaster } from "../../lib/island/druck";
import { isobaren } from "../../lib/island/isobaren";
import { bildHochladen, ebeneAus, verlaufCss, zeichneFlaeche } from "./flaeche";
import { useAnsicht3d } from "./ansicht3d";
import Prognoseleiste, { naechsterOrt } from "./Prognoseleiste";
import { rasterGrenzen, windBild, windBildEcken } from "./windflaeche";
import { useT } from "../../lib/i18n/client";
import { FORMAT_LOCALE, type Sprache } from "../../lib/i18n/sprachen";
import { RICHTUNGEN } from "../../lib/i18n/texte";
import { uebersetze, type TextSchluessel } from "../../lib/i18n/uebersetzen";

const FARBEN = ["#6fd3a8", "#b6e35f", "#f3df3e", "#f6a03a", "#ef5a3c", "#b23fd6"]; // <3, 3–6, 6–9, 9–13, 13–18, >18 m/s
const GRENZEN = [3, 6, 9, 13, 18];
const klasse = (ms: number) => GRENZEN.filter((g) => ms >= g).length;

const STIL_URL = process.env.NEXT_PUBLIC_ISLAND_KARTENSTIL ?? "https://tiles.openfreemap.org/styles/liberty";
const STIL: string | StyleSpecification = STIL_URL === "leer" ? { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#dbe8ee" } }] } : STIL_URL;

type Einheit = "ms" | "kmh";
const umrechnen = (ms: number, e: Einheit) => (e === "kmh" ? ms * 3.6 : ms);
const text = (ms: number, e: Einheit) => `${Math.round(umrechnen(ms, e))}`;
const richtungWort = (g: number, sprache: Sprache) => RICHTUNGEN[sprache][Math.round((((g % 360) + 360) % 360) / 22.5) % 16];

// Wind am Punkt (bilinear), null ausserhalb des Rasters
export function windBei(w: WindRaster, t: number, lat: number, lng: number): { u: number; v: number } | null {
  const fx = (lng - w.lng0) / w.dlng, fy = (lat - w.lat0) / w.dlat;
  if (fx < 0 || fy < 0 || fx > w.nx - 1 || fy > w.ny - 1) return null;
  const x0 = Math.min(Math.floor(fx), w.nx - 2), y0 = Math.min(Math.floor(fy), w.ny - 2);
  const ax = fx - x0, ay = fy - y0;
  const f = (a: number[]) => {
    const i = y0 * w.nx + x0;
    return (a[i] * (1 - ax) + a[i + 1] * ax) * (1 - ay) + (a[i + w.nx] * (1 - ax) + a[i + w.nx + 1] * ax) * ay;
  };
  // Zwischen zwei Stunden (5-Minuten-Schritte) wird linear gemischt
  const t0 = Math.floor(t + 1e-6), t1 = Math.min(t0 + 1, w.u.length - 1), at = Math.max(0, t - t0);
  const misch = (r: number[][]) => (at < 1e-6 || t0 === t1 ? f(r[t0]) : f(r[t0]) * (1 - at) + f(r[t1]) * at);
  return { u: misch(w.u), v: misch(w.v) };
}

// Wind für die ganze Karte: über Island das feine Raster, ringsum das grobe (DWD ICON), mit weichem Übergang
function windUeberall(w: WindRaster, gross: DruckRaster | null, t: number, lat: number, lng: number): { u: number; v: number } | null {
  const fein = windBei(w, t, lat, lng);
  if (!gross) return fein;
  const rand = fein ? Math.min(1, (lat - w.lat0) / 0.8, (w.lat0 + (w.ny - 1) * w.dlat - lat) / 0.8, (lng - w.lng0) / 1.6, (w.lng0 + (w.nx - 1) * w.dlng - lng) / 1.6) : 0;
  if (fein && rand >= 1) return fein;
  const i = indexBei(gross.zeiten, zeitBei(w.zeiten, t));
  const grob = i < 0 ? null : grosswindBei(gross, i, lat, lng);
  if (!fein || !grob) return fein ?? grob;
  const a = Math.max(0, rand);
  return { u: grob.u + (fein.u - grob.u) * a, v: grob.v + (fein.v - grob.v) * a };
}

function pfeilBild(hex: string): ImageData {
  const c = document.createElement("canvas");
  c.width = c.height = 48;
  const x = c.getContext("2d")!;
  x.translate(24, 24);
  x.beginPath();
  x.moveTo(0, -19); x.lineTo(11, 15); x.lineTo(0, 8); x.lineTo(-11, 15); x.closePath();
  x.fillStyle = hex; x.fill();
  x.lineWidth = 2.5; x.strokeStyle = "#0b1b2e"; x.stroke();
  return x.getImageData(0, 0, 48, 48);
}

function kameraBild(): ImageData {
  const c = document.createElement("canvas");
  c.width = c.height = 40;
  const x = c.getContext("2d")!;
  x.fillStyle = "#0b1b2e";
  x.beginPath(); x.roundRect(3, 9, 34, 24, 6); x.fill();
  x.fillRect(12, 5, 14, 6);
  x.strokeStyle = "#fff"; x.lineWidth = 2; x.beginPath(); x.roundRect(3, 9, 34, 24, 6); x.stroke();
  x.fillStyle = "#fff"; x.beginPath(); x.arc(20, 21, 8, 0, Math.PI * 2); x.fill();
  x.fillStyle = "#0b1b2e"; x.beginPath(); x.arc(20, 21, 4.5, 0, Math.PI * 2); x.fill();
  return x.getImageData(0, 0, 40, 40);
}

function stationenGeoJson(st: StationAnzeige[], e: Einheit) {
  return {
    type: "FeatureCollection" as const,
    features: [...st].sort((a, b) => b.wind - a.wind).map((s) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [s.lng, s.lat] },
      properties: { id: s.id, name: s.name, wind: s.wind, boe: s.boe ?? -1, richtung: s.richtung ?? 0, hatR: s.richtung != null, temp: s.temp ?? -999, feuchte: s.feuchte ?? -1, hoehe: s.hoehe ?? -1, zeit: s.zeit ?? "", quelle: s.quelle ?? "", label: text(s.wind, e), prog: s.prognose === true, mWind: s.mess?.wind ?? -1, mBoe: s.mess?.boe ?? -1, mRichtung: s.mess?.richtung ?? -1 },
    })),
  };
}

const WETTER_STUNDE = (o: OrtePrognose["orte"][number], j: number): StundenWetter => ({ code: o.code[Math.round(j)], temp: wertBei(o.temp, j), regen: wertBei(o.regen, j), schnee: wertBei(o.schnee, j), wolken: wertBei(o.wolken, j), wind: wertBei(o.wind, j), boe: wertBei(o.boe, j) });
const alsMs = (zeit: string) => Date.parse(`${zeit.slice(0, 16)}Z`);

const START_FARBEN = ["#1a9641", "#e07b00", "#6b7c90", "#6b7c90"]; // passt, zu stark, Richtung falsch, kein Wert
const startBildId = (richtungen: number[], status: number) => `sp-${START_FARBEN[status]}-${richtungen.join("_")}`;

function webcamsGeoJson(cams: Webcam[]) {
  return { type: "FeatureCollection" as const, features: cams.map((c, i) => ({ type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [c.lng, c.lat] }, properties: { i } })) };
}

const BUCHSTABEN_ZEIGEN = false; // H/T vorerst ausgeblendet

// Buchstabe H/T mit dem Finger oder der Maus verschieben
function ziehbar(verschieben: (e: HTMLElement, dx: number, dy: number) => void): HTMLElement {
  const e = document.createElement("div");
  e.style.cssText = "position:absolute;transform:translate(-50%,-50%);pointer-events:auto;touch-action:none;cursor:grab;user-select:none";
  let von: { x: number; y: number } | null = null;
  e.addEventListener("pointerdown", (ev) => { ev.preventDefault(); von = { x: ev.clientX, y: ev.clientY }; e.setPointerCapture(ev.pointerId); });
  e.addEventListener("pointermove", (ev) => {
    if (!von) return;
    verschieben(e, ev.clientX - von.x, ev.clientY - von.y);
    von = { x: ev.clientX, y: ev.clientY };
  });
  const los = () => { von = null; };
  e.addEventListener("pointerup", los);
  e.addEventListener("pointercancel", los);
  return e;
}

function el(tag: string, props: Record<string, string> = {}, kinder: (Node | string)[] = []): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
  for (const k of kinder) e.append(k);
  return e;
}

const stundeLabel = (iso: string, sprache: Sprache) => {
  const d = new Date(`${iso}:00Z`);
  return d.toLocaleString(FORMAT_LOCALE[sprache], { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
};

const SVG = "http://www.w3.org/2000/svg";
// kleine Kurve: Wind (blau) und Böen (orange) über die ganze Prognose, senkrechte Linie = gewählte Stunde
function verlaufSvg(v: Verlauf, gewaehlt: number, e: Einheit): SVGSVGElement {
  const B = 236, H = 64, L = 26, O = 6, U = 14;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${B} ${H}`);
  svg.setAttribute("width", String(B));
  svg.setAttribute("height", String(H));
  svg.setAttribute("style", "display:block;margin-top:6px");
  const n = Math.max(1, v.zeiten.length - 1);
  const vals = [...v.f, ...v.g].filter((x): x is number => typeof x === "number").map((x) => umrechnen(x, e));
  const max = Math.max(e === "kmh" ? 20 : 5, ...vals) * 1.08;
  const x = (i: number) => L + (i / n) * (B - L - 2);
  const y = (w: number) => H - U - (umrechnen(w, e) / max) * (H - U - O);
  const neu = (tag: string, a: Record<string, string>, t?: string) => {
    const k = document.createElementNS(SVG, tag);
    for (const [n2, w] of Object.entries(a)) k.setAttribute(n2, w);
    if (t) k.textContent = t;
    svg.append(k);
  };
  neu("line", { x1: String(L), x2: String(B - 2), y1: String(H - U), y2: String(H - U), stroke: "#c6d6e6" });
  neu("text", { x: "0", y: String(O + 6), "font-size": "9", fill: "#5b7491" }, String(Math.round(max)));
  neu("text", { x: "0", y: String(H - U), "font-size": "9", fill: "#5b7491" }, "0");
  v.zeiten.forEach((z, i) => {
    const h = Number(z.slice(11, 13));
    if (h === 0 || (h === 12 && n <= 72)) neu("text", { x: String(x(i)), y: String(H - 3), "font-size": "9", "text-anchor": "middle", fill: "#5b7491" }, h === 0 ? z.slice(8, 10) + "." : "12");
  });
  const pfad = (a: (number | null)[]) => {
    let d = "", offen = false;
    a.forEach((w, i) => {
      if (typeof w !== "number") { offen = false; return; }
      d += `${offen ? "L" : "M"}${x(i).toFixed(1)},${y(w).toFixed(1)}`;
      offen = true;
    });
    return d;
  };
  neu("path", { d: pfad(v.g), fill: "none", stroke: "#f6a03a", "stroke-width": "1.3" });
  neu("path", { d: pfad(v.f), fill: "none", stroke: "#2f78c6", "stroke-width": "2" });
  if (gewaehlt >= 0) neu("line", { x1: String(x(gewaehlt)), x2: String(x(gewaehlt)), y1: String(O), y2: String(H - U), stroke: "#0b1b2e", "stroke-dasharray": "3 2" });
  return svg;
}

// «Handy»-Ansicht: schmale Bildschirme, oder Touch-Geräte ohne Maus bis 1200 px. Letzteres deckt aufgeklappte Falt-Handys
// (Surface Duo, Galaxy Z Fold: 880–1100 px breit) ab, die sonst als Desktop gelten würden.
// Meerfarbe des Kartenstils: Safari färbt damit die Flächen neben und unter der Seite ein (sonst helle Balken).
const MEER = "#9ebdff";
// Abstände zu Kamera, runden Ecken und Browserleiste. Die Karte läuft darunter durch, nur die Bedienelemente weichen aus.
const RAND_CSS = `
.ik-karte{--s-t:0px;--s-r:0px;--s-b:0px;--s-l:0px}
.ik-randlos{--s-t:env(safe-area-inset-top,0px);--s-r:env(safe-area-inset-right,0px);--s-l:env(safe-area-inset-left,0px);--s-b:env(safe-area-inset-bottom,0px);height:100vh;height:100dvh}
.ik-seite{--s-b:max(env(safe-area-inset-bottom,0px),calc(100lvh - 100dvh));height:100vh;height:100lvh}
.ik-karte .maplibregl-ctrl-top-left,.ik-karte .maplibregl-ctrl-top-right{top:var(--s-t)}
.ik-karte .maplibregl-ctrl-bottom-left,.ik-karte .maplibregl-ctrl-bottom-right{bottom:var(--s-b)}
.ik-karte .maplibregl-ctrl-top-left,.ik-karte .maplibregl-ctrl-bottom-left{left:var(--s-l)}
.ik-karte .maplibregl-ctrl-top-right,.ik-karte .maplibregl-ctrl-bottom-right{right:var(--s-r)}
.ik-karte .maplibregl-popup{z-index:1} /* über den Windpartikeln */
.ik-versteckt .maplibregl-ctrl-top-right>:not(:has(.maplibregl-ctrl-compass)){display:none} /* der Kompass der 3D-Ansicht bleibt */
.ik-griff{flex:none;width:30px;height:30px;padding:0;border:1px solid #c6d6e6;border-radius:999px;background:rgba(255,255,255,0.96);color:#33506f;font-size:16px;line-height:1;cursor:move;touch-action:none;user-select:none;-webkit-user-select:none;box-shadow:0 1px 4px rgba(0,0,0,.3);pointer-events:auto}
.ik-karte .maplibregl-ctrl-top-right>.ik-griff{margin:10px 10px 0 0;float:right;clear:both}
.ik-versteckt .maplibregl-ctrl-top-right>.ik-griff{display:none}
.ik-felder:not(:has(>.ik-inhalt>*))>.ik-griff{display:none}
.ik-unten>*{pointer-events:auto}`;
const STUNDEN_VORAUS = 7 * 24; // Länge der Zeitleiste ab jetzt

/** Anfang und Ende (Stundenindex) des 24-Stunden-Fensters, in dem t liegt: zuerst die nächsten 24 Stunden ab jetzt,
 *  danach die folgenden 24-Stunden-Blöcke bis zum Ende der Zeitleiste. */
function tagesFenster(t: number, start: number, ende: number): [number, number] {
  const n = Math.max(0, Math.ceil((t - start) / 24 - 1e-6) - 1);
  const von = start + 24 * n + (n > 0 ? 1 / SCHRITTE_PRO_STUNDE : 0);
  return [von, Math.min(ende, start + 24 * (n + 1))];
}
const MS_PRO_STUNDE = 800 / 0.6; // Abspieltempo bei 1×
const TEMPI = [0.5, 1, 2, 4];
const MENUE_STIL: React.CSSProperties = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, width: "min(340px, 100%)", flexBasis: "100%", maxHeight: "65dvh", overflowY: "auto", padding: 8, background: "rgba(255,255,255,0.96)", borderRadius: 16, boxShadow: "0 6px 24px rgba(0,0,0,0.3)" };
const HANDY = "(max-width: 760px), (pointer: coarse) and (hover: none) and (max-width: 1400px)"; // bis iPad Pro quer

const quadrat = (f: number[]) => ({ display: "inline-block", width: 10, height: 10, background: `rgba(${f.join(",")})` });

export default function IslandKarte({ einstellungen }: { einstellungen: KartenEinstellungen }) {
  const { sprache, t: tx } = useT();
  const spracheRef = useRef<Sprache>(sprache);
  const huelle = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const regenCanvas = useRef<HTMLCanvasElement | null>(null); // Bild der Regenfläche
  const karte = useRef<MapLibreMap | null>(null);
  const windRef = useRef<WindRaster | null>(null);
  const tRef = useRef(0);
  const zeigeWindRef = useRef(true);
  const dunkelRef = useRef(true); // dunkle Partikel auf der Windfläche
  const flaecheCanvas = useRef<HTMLCanvasElement | null>(null); // Bild der Windfläche, wird als Kartenebene gezeigt
  const druckBox = useRef<HTMLDivElement>(null);
  const druckRef = useRef<DruckRaster | null>(null);
  // Buchstaben H/T: je Zentrum ein bleibendes Element, das man verschieben kann (dx/dy in Pixeln)
  const druckSpuren = useRef<{ art: string; lat: number; lng: number; dx: number; dy: number; el: HTMLElement }[]>([]);
  const druckNeu = useRef<() => void>(() => {});
  const [wetterkarten, setWetterkarten] = useState<{ lat: number; lng: number; zoom: number } | null>(null);
  const einheitRef = useRef<Einheit>("kmh");
  const camsRef = useRef<Webcam[]>([]);
  const regionRef = useRef<(id: string, zoom: number) => void>(() => {});
  const prognoseRef = useRef<{ p: StationsPrognose; idx: Map<number, number> } | null>(null);

  const [bereit, setBereit] = useState(false);
  const [wind, setWind] = useState<WindRaster | null>(null);
  const [regenDaten, setRegenDaten] = useState<RegenRaster | null>(null);
  const [prognose, setPrognose] = useState<StationsPrognose | null>(null);
    const [region, setRegion] = useState("ganz"); // "" = frei bewegt
  const [orteDaten, setOrteDaten] = useState<OrtePrognose | null>(null);
  const [bebenDaten, setBebenDaten] = useState<Erdbeben[] | null>(null);
  const [warnDaten, setWarnDaten] = useState<{ abgerufen: string; warnungen: Warnung[] } | null>(null);
  const [warnStatus, setWarnStatus] = useState<"laedt" | "ok" | "fehler">("laedt");
  const [zeigeSymbole, setZeigeSymbole] = useState(einstellungen.wetter || einstellungen.prognose);
  const [zeigeStart, setZeigeStart] = useState(einstellungen.startplaetze);
  const [startplaetze, setStartplaetze] = useState<Startplatz[]>([]);
  const startRef = useRef<Startplatz[]>([]);
  useEffect(() => {
    let weg = false;
    const setzen = (l: Startplatz[]) => { if (!weg) { startRef.current = l; setStartplaetze(l); } };
    fetch("/api/island/startplaetze")
      .then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json() as Promise<Startplatz[]>; })
      .then(setzen)
      .catch(() => setzen(STARTPLAETZE));
    return () => { weg = true; };
  }, []);
  // Smartphone: alle Schaltflächen ausblenden, damit mehr Karte sichtbar ist
  const [schmal, setSchmal] = useState(false);
  const [menueOffen, setMenueOffen] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia(HANDY);
    const f = () => setSchmal(mq.matches);
    f();
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  const versteckt = schmal && !menueOffen;

  // Eigener Standort (GPS des Geräts). Die Position bleibt im Browser, sie wird nirgends hin gesendet.
  const [standortAn, setStandortAn] = useState(einstellungen.standort);
  const selbstBewegt = useRef(false);
  const standortVonHand = useRef(false); // Fehlermeldungen nur, wenn jemand den Knopf gedrückt hat
  const [standortStatus, setStandortStatus] = useState<"" | "sucht" | "ok" | "verweigert" | "ausserhalb" | "fehler">("");
  const standortMarker = useRef<Marker | null>(null);
  useEffect(() => {
    if (!standortAn) return;
    const m = karte.current;
    if (!m || !bereit) return;
    const melden = (s: "verweigert" | "ausserhalb" | "fehler") => { setStandortStatus(standortVonHand.current ? s : ""); setStandortAn(false); };
    if (!("geolocation" in navigator)) { melden("fehler"); return; }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStandortStatus("sucht");
    let erster = true;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const lng = pos.coords.longitude, lat = pos.coords.latitude;
        const im = lng >= -32 && lng <= -5 && lat >= 61.5 && lat <= 68.5;
        if (!im) { melden("ausserhalb"); return; }
        if (!standortMarker.current) {
          const el = document.createElement("div");
          el.setAttribute("aria-label", "Standort");
          el.style.cssText = "width:18px;height:18px;border-radius:50%;background:#1a73e8;border:3px solid #fff;box-shadow:0 0 0 2px rgba(26,115,232,.35),0 1px 6px rgba(0,0,0,.45);pointer-events:none";
          standortMarker.current = new Marker({ element: el }).setLngLat([lng, lat]).addTo(m);
        } else standortMarker.current.setLngLat([lng, lat]);
        setStandortStatus("ok");
        // Beim automatischen Start nicht ganz so nah, damit die Regionen anklickbar bleiben
        // Beim Start ohne Animation (ein Flug würde beim Anpassen der Ränder abgebrochen) – und nur, wenn noch niemand die Karte bewegt hat.
        if (erster) {
          erster = false;
          if (standortVonHand.current) { setRegion(""); m.flyTo({ center: [lng, lat], zoom: Math.max(m.getZoom(), 9), duration: 900 }); }
          else if (einstellungen.gpsFokus && !selbstBewegt.current) { setRegion(""); m.jumpTo({ center: [lng, lat], zoom: 7 }); }
        }
      },
      (err) => melden(err.code === 1 ? "verweigert" : "fehler"),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
    );
    return () => {
      navigator.geolocation.clearWatch(id);
      standortMarker.current?.remove();
      standortMarker.current = null;
    };
  }, [standortAn, bereit, einstellungen.gpsFokus]);
  const markerRef = useRef(new globalThis.Map<string, { marker: Marker; schluessel: string }>());
  const orteRef = useRef<OrtePrognose | null>(null);
  const [stationen, setStationen] = useState<Station[]>([]);
  const [webcams, setWebcams] = useState<Webcam[]>([]);
  const [fehler, setFehler] = useState<TextSchluessel[]>([]);
  const [start, setStart] = useState(0);
  const [t, setT] = useState(0);
  const [einheit, setEinheit] = useState<Einheit>(einstellungen.meterProSekunde ? "ms" : "kmh");
  const [zeigeWind, setZeigeWind] = useState(einstellungen.wind);
  const [zeigeRegen, setZeigeRegen] = useState(einstellungen.regen);
  const [zeigeStationen, setZeigeStationen] = useState(einstellungen.stationen);
  const [zeigeZeit, setZeigeZeit] = useState(einstellungen.zeitleiste || einstellungen.prognose);
  // Vorhersage abspielen (erst auf Knopfdruck, die Daten sind dann schon geladen): in 5-Minuten-Schritten, am Ende wieder von vorne
  const [spielt, setSpielt] = useState(einstellungen.abspielen);
  const [tempo, setTempo] = useState(1);
  // Wetterprognose über der Zeitleiste
  const [zeigeVorschau, setZeigeVorschau] = useState(einstellungen.prognose);
  const [zeigeMeteo, setZeigeMeteo] = useState(einstellungen.meteogramm);
  const [meteoGross, setMeteoGross] = useState(false);
  const [vorschauOrt, setVorschauOrt] = useState(""); // "" = Ort an der Kartenmitte
  const [mitte, setMitte] = useState({ lat: 64.1466, lng: -21.9426 });
  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit || !(zeigeVorschau || zeigeMeteo)) return;
    const f = () => { const c = m.getCenter(); setMitte({ lat: c.lat, lng: c.lng }); };
    f();
    m.on("moveend", f);
    return () => { m.off("moveend", f); };
  }, [bereit, zeigeVorschau, zeigeMeteo]);
  const letzteStunde = wind ? Math.min(wind.zeiten.length - 1, Math.floor(start) + STUNDEN_VORAUS) : 0;
  const [skala, setSkala] = useState<"tag" | "woche">("woche"); // Bereich des Zeitreglers
  useEffect(() => {
    if (!spielt || letzteStunde <= start) return;
    // Im Tagesmodus läuft die Animation innerhalb des 24-Stunden-Fensters im Kreis
    const grenzen = (x: number): [number, number] => (skala === "tag" ? tagesFenster(x, start, letzteStunde) : [start, letzteStunde]);
    // Schneller = grössere Schritte (nicht häufiger zeichnen), langsamer = längere Pausen
    const schritt = Math.max(1, tempo) / SCHRITTE_PRO_STUNDE;
    const id = setInterval(() => { if (!document.hidden) setT((x) => { const [von, bis] = grenzen(x); return x >= bis - 1e-6 ? von : Math.min(bis, aufSchritt(x + schritt)); }); }, MS_PRO_STUNDE / SCHRITTE_PRO_STUNDE / Math.min(1, tempo));
    return () => clearInterval(id);
  }, [spielt, start, letzteStunde, tempo, skala]);
  const [zeigeLegende, setZeigeLegende] = useState(einstellungen.legende);
  const [echtVollbild, setVollbild] = useState(false); // Browser-Vollbild (Fullscreen API)
  const [notVollbild, setNotVollbild] = useState(einstellungen.vollbild); // Ersatz, wenn der Browser (z. B. iPhone) kein Element-Vollbild kann
  const vollbild = echtVollbild || notVollbild;
  // Smartphone: Karte startet ohne Schaltflächen. Das Vollbild beim Laden ist ein Seitenersatz (echtes Browser-Vollbild braucht einen Fingertipp).
  useEffect(() => {
    const startSmartphone = () => { setMenueOffen(false); setZeigeZeit(einstellungen.zeitleisteHandy || einstellungen.prognose); };
    if (window.matchMedia(HANDY).matches) startSmartphone();
  }, [einstellungen.zeitleisteHandy, einstellungen.prognose]);
  const [karteFehler, setKarteFehler] = useState<"" | TextSchluessel>("");

  const [zeigeWolken, setZeigeWolken] = useState(einstellungen.wolken);
  const meteoRef = useRef(einstellungen.meteogramm);
  const [zeigeWebcams, setZeigeWebcams] = useState(einstellungen.webcams);
  const [zeigeBeben, setZeigeBeben] = useState(einstellungen.erdbeben);
  const [zeigeIsobaren, setZeigeIsobaren] = useState(einstellungen.isobaren);
  const [zeigeWarnungen, setZeigeWarnungen] = useState(einstellungen.warnungen);
  const [zeigeSchatten, setZeigeSchatten] = useState(einstellungen.schatten);
  const [zeigeNordlicht, setZeigeNordlicht] = useState(einstellungen.nordlicht);
  const [zeigeStrassen, setZeigeStrassen] = useState(einstellungen.strassen);
  const [geoeffnet] = useState(() => Date.now());
  const kartenZeit = wind ? Date.parse(`${zeitBei(wind.zeiten, t)}Z`) : geoeffnet;
  const nacht = useNachtEbene(karte, bereit, zeigeSchatten, zeigeNordlicht, kartenZeit);
  // Bei Nordlicht und Dunkelheit nur die klaren Gebiete zeigen, ohne graue Wolken
  const wolkenAn = zeigeWolken && !(zeigeNordlicht && nacht.dunkel);
  const wolkenStand = useWolkenEbene(karte, bereit, wolkenAn, kartenZeit);
  useEffect(() => { meteoRef.current = zeigeMeteo; }, [zeigeMeteo]);
  const [zeige3d, setZeige3d] = useState(einstellungen.ansicht3d);
  const hoehenFaktor = useAnsicht3d(karte, bereit, zeige3d, () => standortMarker.current?.getLngLat().toArray() ?? null);
  const strassen = useStrassenEbene(karte, bereit, zeigeStrassen, tx);
  const [zeigeSatellit, setZeigeSatellit] = useState(einstellungen.satellit);
  useSatellitEbene(karte, bereit, zeigeSatellit);
  // Auch die Zoom-Knöpfe lassen sich verschieben
  useEffect(() => {
    const rahmen = huelle.current, ecke = rahmen?.querySelector<HTMLElement>(".maplibregl-ctrl-top-right");
    if (!bereit || !rahmen || !ecke) return;
    const griff = document.createElement("button");
    griff.type = "button";
    griff.className = "ik-griff";
    griff.textContent = "✥";
    griff.title = uebersetze(spracheRef.current, "karte.verschieben");
    griff.setAttribute("aria-label", griff.title);
    ecke.prepend(griff);
    const ende = verschiebbar(griff, ecke, rahmen, "zoom");
    return () => { ende(); griff.remove(); };
  }, [bereit]);

  // Daten laden
  useEffect(() => {
    let weg = false;
    const hol = async <T,>(url: string): Promise<T> => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status}`);
      return (await r.json()) as T;
    };
    Promise.allSettled([hol<WindRaster>("/api/island/wind"), hol<Station[]>("/api/island/stationen"), hol<Webcam[]>("/api/island/webcams"), hol<RegenRaster>("/api/island/regen"), hol<OrtePrognose>("/api/island/orte"), hol<{ beben: Erdbeben[] }>("/api/island/erdbeben"), hol<{ abgerufen: string; warnungen: Warnung[] }>("/api/island/warnungen")]).then(([w, s, c, rg, og, eb, wa]) => {
      if (weg) return;
      const f: TextSchluessel[] = [];
      if (w.status === "fulfilled") {
        const jetzt = new Date().toISOString();
        const i = w.value.zeiten.findIndex((z) => z.slice(0, 13) === jetzt.slice(0, 13));
        const ab = i < 0 ? 0 : aufSchritt(i + Math.floor((Number(jetzt.slice(14, 16)) / 60) * SCHRITTE_PRO_STUNDE) / SCHRITTE_PRO_STUNDE);
        setWind(w.value);
        setStart(ab);
        setT(ab);
      } else f.push("karte.quelleWind");
      if (s.status === "fulfilled") setStationen(s.value);
      else f.push("karte.quelleStationen");
      if (c.status === "fulfilled") setWebcams(c.value);
      else f.push("karte.quelleWebcams");
      if (rg.status === "fulfilled") setRegenDaten(rg.value);
      else f.push("karte.quelleRegen");
      if (og.status === "fulfilled") { orteRef.current = og.value; setOrteDaten(og.value); }
      else f.push("karte.quelleOrte");
      if (eb.status === "fulfilled") setBebenDaten(eb.value.beben);
      else f.push("karte.quelleErdbeben");
      if (wa.status === "fulfilled") { setWarnDaten(wa.value); setWarnStatus("ok"); }
      else setWarnStatus("fehler");
      setFehler((alt) => [...alt.filter((k) => k === "karte.quelleStationsprognose"), ...f]);
    });
    return () => {
      weg = true;
    };
  }, []);

  useEffect(() => {
    windRef.current = wind;
    tRef.current = t;
    zeigeWindRef.current = zeigeWind;
    dunkelRef.current = zeigeWind && !zeigeRegen;
  }, [wind, t, zeigeWind, zeigeRegen]);

  // Karte anlegen
  useEffect(() => {
    if (!box.current) return;
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({ container: box.current, style: STIL, bounds: GANZ_ISLAND, fitBoundsOptions: { padding: { top: 110, bottom: 50, left: 8, right: 8 } }, minZoom: 3.5, maxZoom: 12, maxBounds: [[-50, 54], [10, 74]], attributionControl: false, fadeDuration: 0, cooperativeGestures: window.matchMedia("(pointer: coarse)").matches });
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setKarteFehler(/webgl/i.test(m) ? "karte.webgl" : "karte.nichtVerfuegbar");
      return;
    }
    karte.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new AttributionControl({ compact: true, customAttribution: `${uebersetze(spracheRef.current, "karte.attrWind")}: <a href="https://open-meteo.com" target="_blank" rel="noopener noreferrer">Open-Meteo</a> · ${uebersetze(spracheRef.current, "karte.attrStationen").replace("&", "&amp;")}: <a href="https://www.vegagerdin.is" target="_blank" rel="noopener noreferrer">Vegagerðin</a>, <a href="https://en.vedur.is" target="_blank" rel="noopener noreferrer">Veðurstofa Íslands</a>` }));
    // Quellenangabe von Anfang an zum «i» eingeklappt. MapLibre klappt sie einmal selbst auf, je nachdem schon beim
    // Hinzufügen oder erst mit der ersten Quelle; genau das nehmen wir zurück. Antippen öffnet sie danach wie gewohnt.
    const quellen = map.getContainer().querySelector(".maplibregl-ctrl-attrib");
    const zuklappen = () => {
      if (!quellen?.classList.contains("maplibregl-compact")) return false;
      quellen.classList.remove("maplibregl-compact-show");
      quellen.removeAttribute("open");
      return true;
    };
    const einklappen = new MutationObserver(() => { if (zuklappen()) einklappen.disconnect(); });
    if (quellen && !zuklappen()) einklappen.observe(quellen, { attributes: true, attributeFilter: ["class"] });
    map.on("error", (e) => {
      const m = e.error?.message ?? "";
      if (/style|Failed to fetch|NetworkError/i.test(m)) setKarteFehler("karte.basiskarte");
    });
    map.on("load", () => {
      FARBEN.forEach((f, i) => map.addImage(`pf${i}`, pfeilBild(f), { pixelRatio: 2 }));
      map.addImage("kamera", kameraBild(), { pixelRatio: 2 });
      map.addSource("stationen", { type: "geojson", data: stationenGeoJson([], "kmh") });
      map.addSource("webcams", { type: "geojson", data: webcamsGeoJson([]) });
      map.addImage("vulkan3", vulkanBild("#f08a24"), { pixelRatio: 2 });
      map.addImage("vulkan4", vulkanBild("#d93025"), { pixelRatio: 2 });
      map.addImage("vulkan5", vulkanBild("#8c32c8"), { pixelRatio: 2 });
      map.addSource("warnungen", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addSource("erdbeben", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "warnungen-flaeche", type: "fill", source: "warnungen", paint: { "fill-color": ["get", "farbe"], "fill-opacity": 0.16 } });
      map.addLayer({ id: "warnungen-linie", type: "line", source: "warnungen", paint: { "line-color": ["get", "farbe"], "line-width": 2.2, "line-opacity": 0.85 } });
      // Regionen: anklickbare Flächen unter Stationen und Webcams
      const rn = (k: TextSchluessel) => uebersetze(spracheRef.current, k);
      map.addSource("regionen", { type: "geojson", data: regionenFlaechen(rn), promoteId: "id" });
      map.addSource("regionen-namen", { type: "geojson", data: regionenNamen(rn) });
      map.addLayer({
        id: "regionen-flaeche", type: "fill", source: "regionen", maxzoom: 8,
        paint: { "fill-color": "#2f78c6", "fill-opacity": ["case", ["boolean", ["feature-state", "aktiv"], false], 0, ["boolean", ["feature-state", "hover"], false], 0.2, 0.05] },
      });
      map.addLayer({
        id: "regionen-linie", type: "line", source: "regionen", maxzoom: 8,
        paint: { "line-color": "#1f5fa8", "line-width": ["case", ["boolean", ["feature-state", "aktiv"], false], 2.4, 1.2], "line-opacity": ["case", ["boolean", ["feature-state", "aktiv"], false], 0.9, 0.5], "line-dasharray": [3, 2] },
      });
      // Startplätze: passende immer, die übrigen erst ab Zoom 7 (sonst wird die Übersicht zu voll)
      map.addSource("startplaetze", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "startplaetze", type: "symbol", source: "startplaetze",
        filter: ["any", ["==", ["get", "status"], 0], [">=", ["zoom"], 7]],
        layout: { "icon-image": ["get", "bild"], "icon-size": ["interpolate", ["linear"], ["zoom"], 5, 0.65, 9, 1.1], "icon-allow-overlap": true, "symbol-sort-key": ["-", 0, ["get", "status"]] },
      });
      map.addLayer({
        id: "startplaetze-text", type: "symbol", source: "startplaetze", minzoom: 9,
        layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": 11, "text-offset": [0, 1.4], "text-anchor": "top", "text-optional": true },
        paint: { "text-color": "#14532d", "text-halo-color": "rgba(255,255,255,0.92)", "text-halo-width": 1.6 },
      });
      map.addLayer({
        id: "webcams", type: "symbol", source: "webcams",
        layout: { "icon-image": "kamera", "icon-size": ["interpolate", ["linear"], ["zoom"], 5, 0.45, 9, 0.8], "icon-allow-overlap": false, "icon-padding": 4 },
      });
      map.addLayer({
        id: "stationen", type: "symbol", source: "stationen",
        layout: {
          "icon-image": ["step", ["get", "wind"], "pf0", 3, "pf1", 6, "pf2", 9, "pf3", 13, "pf4", 18, "pf5"],
          "icon-rotate": ["+", ["get", "richtung"], 180], "icon-rotation-alignment": "map", "icon-allow-overlap": true,
          "icon-size": ["interpolate", ["linear"], ["zoom"], 5, 0.5, 9, 0.85],
        },
        paint: { "icon-opacity": ["case", ["get", "hatR"], 1, 0.45] },
      });
      map.addLayer({
        id: "stationen-text", type: "symbol", source: "stationen", minzoom: 5.8,
        layout: { "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"], "text-size": 11, "text-offset": [0, 1.5], "text-anchor": "top", "text-optional": true },
        paint: { "text-color": "#0b1b2e", "text-halo-color": "rgba(255,255,255,0.92)", "text-halo-width": 1.6 },
      });
      map.addLayer({
        id: "regionen-text", type: "symbol", source: "regionen-namen", maxzoom: 7,
        layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-max-width": 7, "text-allow-overlap": false },
        paint: { "text-color": "#1f5fa8", "text-halo-color": "rgba(255,255,255,0.9)", "text-halo-width": 1.8 },
      });
      let hover: string | null = null;
      map.on("mousemove", "regionen-flaeche", (e: MapMouseEvent & { features?: MapGeoJSONFeature[] }) => {
        const id = String(e.features?.[0]?.properties?.id ?? "");
        if (!id || id === hover) return;
        if (hover) map.setFeatureState({ source: "regionen", id: hover }, { hover: false });
        hover = id;
        map.setFeatureState({ source: "regionen", id }, { hover: true });
        if (!map.queryRenderedFeatures(e.point, { layers: ["stationen", "webcams", "erdbeben", "startplaetze"] }).length) map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "regionen-flaeche", () => {
        if (hover) map.setFeatureState({ source: "regionen", id: hover }, { hover: false });
        hover = null;
      });
      // Klick auf die Karte: in die Region zoomen, nochmals klicken führt zurück auf ganz Island
      map.on("click", (e: MapMouseEvent) => {
        // Klicks auf Symbole gehören diesen; ist ein Fenster offen, schliesst der Klick nur das Fenster
        if (map.queryRenderedFeatures(e.point, { layers: ["stationen", "webcams", "erdbeben", "startplaetze"] }).length) return;
        if (map.getContainer().querySelector(".maplibregl-popup")) return;
        if (map.getLayer("strassen") && map.getLayoutProperty("strassen", "visibility") !== "none" && map.queryRenderedFeatures([[e.point.x - 5, e.point.y - 5], [e.point.x + 5, e.point.y + 5]], { layers: ["strassen"] }).length) return;
        regionRef.current(regionBei(e.lngLat.lng, e.lngLat.lat), map.getZoom());
      });
      map.on("movestart", (e: { originalEvent?: unknown }) => { if (e.originalEvent) { selbstBewegt.current = true; setRegion(""); } });
      map.addLayer({
        id: "erdbeben", type: "symbol", source: "erdbeben",
        layout: {
          "icon-image": ["case", [">=", ["get", "m"], 5], "vulkan5", [">=", ["get", "m"], 4], "vulkan4", "vulkan3"],
          "icon-size": ["interpolate", ["linear"], ["get", "m"], 3, 1, 4, 1.25, 5, 1.5, 6, 1.75],
          "icon-allow-overlap": true, "symbol-sort-key": ["get", "m"],
          "text-field": ["get", "mText"], "text-font": ["Noto Sans Bold"], "text-size": 13, "text-anchor": "left", "text-offset": [1.05, 0], "text-optional": true, "text-allow-overlap": false,
        },
        paint: { "icon-opacity": ["interpolate", ["linear"], ["get", "alterH"], 0, 1, 168, 0.5], "text-color": "#3a0d0d", "text-halo-color": "rgba(255,255,255,0.95)", "text-halo-width": 2 },
      });
      for (const id of ["stationen", "webcams", "erdbeben", "startplaetze"]) {
        map.on("mouseenter", id, () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", id, () => (map.getCanvas().style.cursor = ""));
      }
      map.on("click", "stationen", (e: MapMouseEvent & { features?: MapGeoJSONFeature[] }) => {
        const f = e.features?.[0];
        if (!f || map.queryRenderedFeatures(e.point, { layers: ["erdbeben"] }).length) return; // Erdbeben liegt obenauf
        const p = f.properties as Record<string, string | number | boolean>;
        const tt = (k: TextSchluessel, w?: Record<string, string | number>) => uebersetze(spracheRef.current, k, w);
        const zeile = (k: string, v: string) => el("div", {}, [el("span", { style: "color:#5b7491" }, [`${k}: `]), v]);
        const E = einheitRef.current, einh = E === "kmh" ? "km/h" : "m/s";
        const prog = p.prog === true;
        const zeit = zeitBei(windRef.current?.zeiten ?? [], tRef.current);
        const windText = (w: number, b: number, r: number, hat: boolean) => `${text(w, E)} ${einh}${hat ? ` ${tt("popup.aus")} ${richtungWort(r, spracheRef.current)}` : ""}${b >= 0 ? `, ${tt("popup.boeen")} ${text(b, E)} ${einh}` : ""}`;
        const pr = prognoseRef.current;
        const vl = pr ? verlauf(pr.p, pr.idx, Number(p.id)) : null;
        const inhalt = el("div", { style: "font:13px/1.5 system-ui,sans-serif;color:#0b1b2e;min-width:170px" }, [
          el("strong", { style: "font-size:14px" }, [String(p.name)]),
          ...(prog ? [el("div", { style: "color:#2f78c6;font-size:12px;font-weight:600;margin-top:2px" }, [tt("popup.prognoseFuer", { zeit: stundeLabel(zeit, spracheRef.current) })])] : []),
          zeile(tt("popup.wind"), `${text(Number(p.wind), E)} ${einh}${p.hatR ? ` ${tt("popup.aus")} ${richtungWort(Number(p.richtung), spracheRef.current)}` : ""}`),
          ...(Number(p.boe) >= 0 ? [zeile(tt("popup.boeen"), `${text(Number(p.boe), E)} ${einh}`)] : []),
          ...(prog ? [zeile(tt("popup.gemessen"), windText(Number(p.mWind), Number(p.mBoe), Number(p.mRichtung), Number(p.mRichtung) >= 0))] : []),
          ...(zeit ? [iconZeile(e.lngLat.lat, e.lngLat.lng, zeit, (w, b, r) => windText(w, b ?? -1, r ?? 0, r != null))] : []),
          ...(Number(p.temp) > -900 ? [zeile(tt("popup.temperatur"), `${Number(p.temp).toFixed(1)} °C`)] : []),
          ...(Number(p.feuchte) >= 0 ? [zeile(tt("popup.feuchte"), `${Math.round(Number(p.feuchte))} %`)] : []),
          ...(Number(p.hoehe) >= 0 ? [zeile(tt("popup.hoehe"), `${Math.round(Number(p.hoehe))} m`)] : []),
          ...(vl ? [verlaufSvg(vl, indexBei(vl.zeiten, zeit), E), el("div", { style: "color:#5b7491;font-size:11px" }, [tt("popup.verlauf")])] : []),
          ...(p.zeit ? [el("div", { style: "color:#5b7491;font-size:11px;margin-top:4px" }, [tt("popup.messung", { zeit: stundeLabel(String(p.zeit).slice(0, 16), spracheRef.current) })])] : []),
          ...(p.quelle ? [el("div", { style: "color:#5b7491;font-size:11px" }, [tt("popup.quelle", { name: p.quelle === "vedur" ? "Veðurstofa Íslands" : "Vegagerðin" })])] : []),
        ]);
        new Popup({ maxWidth: "280px" }).setLngLat(e.lngLat).setDOMContent(inhalt).addTo(map);
      });
      map.on("click", "webcams", (e: MapMouseEvent & { features?: MapGeoJSONFeature[] }) => {
        const f = e.features?.[0];
        if (!f || map.queryRenderedFeatures(e.point, { layers: ["erdbeben"] }).length) return;
        const cam = camsRef.current[Number((f.properties as { i: number }).i)];
        if (!cam) return;
        const bild = el("img", { alt: cam.bilder[0]?.text || cam.name, src: cam.bilder[0]?.url ?? "", style: "display:block;width:300px;max-width:100%;border-radius:8px;background:#e6eef5;min-height:120px" }) as HTMLImageElement;
        const beschr = el("div", { style: "font-size:12px;color:#33506f;margin:6px 0 4px" }, [cam.bilder[0]?.text ?? ""]);
        const knoepfe = cam.bilder.map((b, i) => {
          const k = el("button", { type: "button", style: "border:1px solid #cfe0f2;background:#fff;border-radius:6px;padding:3px 8px;font-size:12px;cursor:pointer;color:#0b1b2e" }, [String(i + 1)]);
          k.addEventListener("click", () => {
            bild.src = b.url;
            bild.alt = b.text || cam.name;
            beschr.textContent = b.text;
          });
          return k;
        });
        const inhalt = el("div", { style: "font:13px/1.4 system-ui,sans-serif;color:#0b1b2e" }, [
          el("strong", { style: "font-size:14px" }, [cam.name + (cam.strasse ? ` · ${cam.strasse}` : "")]),
          el("div", { style: "margin-top:6px" }, [bild]),
          beschr,
          ...(knoepfe.length > 1 ? [el("div", { style: "display:flex;gap:4px;flex-wrap:wrap" }, knoepfe)] : []),
          el("div", { style: "color:#5b7491;font-size:11px;margin-top:6px" }, [uebersetze(spracheRef.current, "popup.bild")]),
        ]);
        new Popup({ maxWidth: "330px" }).setLngLat(e.lngLat).setDOMContent(inhalt).addTo(map);
      });
      map.on("click", "startplaetze", (e: MapMouseEvent & { features?: MapGeoJSONFeature[] }) => {
        const f = e.features?.[0];
        if (!f || map.queryRenderedFeatures(e.point, { layers: ["stationen", "webcams", "erdbeben"] }).length) return; // die liegen obenauf
        const p = f.properties as Record<string, string | number>;
        const sp = startRef.current[Number(p.i)];
        if (!sp) return;
        const tt = (k: TextSchluessel, w?: Record<string, string | number>) => uebersetze(spracheRef.current, k, w);
        const zeile = (k: string, v: string) => el("div", {}, [el("span", { style: "color:#5b7491" }, [`${k}: `]), v]);
        const E = einheitRef.current, einh = E === "kmh" ? "km/h" : "m/s", status = Number(p.status);
        const g = grenzen(sp), sp1 = spracheRef.current;
        const beschreibung = (sp1 === "en" ? sp.beschreibung_en : sp1 === "is" ? sp.beschreibung_is : sp.beschreibung) || (sp1 === "is" && sp.beschreibung_en) || sp.beschreibung || sp.beschreibung_en || sp.beschreibung_is || "";
        const bilder = (sp.bilder ?? []).filter((b) => b.startsWith("https://"));
        const link = (href: string, name: string) => el("a", { href, target: "_blank", rel: "noopener noreferrer", style: "color:#2f78c6;font-weight:600" }, [name]);
        const inhalt = el("div", { style: "font:13px/1.5 system-ui,sans-serif;color:#0b1b2e;min-width:180px;max-height:45vh;overflow-y:auto" }, [
          el("strong", { style: "font-size:14px" }, [`🪂 ${sp.name}`]),
          el("div", { style: `color:${START_FARBEN[status]};font-weight:700` }, [tt(status === 0 ? "start.passt" : status === 1 ? "start.stark" : status === 2 ? "start.falsch" : "start.unbekannt")]),
          zeile(tt("start.richtung"), sp.richtungen.length === 0 ? "–" : sp.richtungen.length === 16 ? tt("start.alle") : sp.richtungen.map((x) => RICHTUNGEN[spracheRef.current][x]).join(", ")),
          ...(status < 3 ? [
            zeile(tt("popup.wind"), `${text(Number(p.wind), E)} ${einh} ${tt("popup.aus")} ${richtungWort(Number(p.richtung), spracheRef.current)}${Number(p.boe) >= 0 ? `, ${tt("popup.boeen")} ${text(Number(p.boe), E)} ${einh}` : ""}`),
            el("div", { style: "color:#5b7491;font-size:11px" }, [p.station ? tt("start.vonStation", { name: String(p.station), km: Math.max(1, Math.round(Number(p.km))) }) : tt("start.vonModell", { zeit: stundeLabel(String(p.zeit), spracheRef.current) })]),
          ] : []),
          ...(bilder.length ? [el("div", { style: "display:flex;gap:6px;overflow-x:auto;margin-top:6px" }, bilder.map((b) => el("img", { src: b, alt: sp.name, loading: "lazy", style: `height:130px;border-radius:8px;object-fit:cover;flex:none;${bilder.length === 1 ? "width:100%" : "width:190px"}` })))] : []),
          ...(beschreibung ? [el("div", { style: "margin-top:6px;white-space:pre-line" }, [beschreibung])] : []),
          ...(sp.gefahren ? [el("div", { style: "margin-top:6px;background:#fff3e0;color:#7a4300;border-radius:8px;padding:5px 8px;white-space:pre-line" }, [`⚠️ ${sp.gefahren}`])] : []),
          ...(sp.schwierigkeit ? [zeile(tt("start.schwierigkeit"), tt(`start.${sp.schwierigkeit}`))] : []),
          ...(sp.hoehe != null ? [zeile(tt("popup.hoehe"), `${sp.hoehe} m`)] : []),
          ...(sp.zustieg ? [zeile(tt("start.zustieg"), sp.zustieg)] : []),
          ...(sp.parkplatz ? [zeile(tt("start.parkplatz"), sp.parkplatz)] : []),
          ...(sp.landeplatz ? [zeile(tt("start.landeplatz"), sp.landeplatz)] : []),
          el("div", { style: "margin-top:6px" }, [link(`https://www.google.com/maps/search/?api=1&query=${sp.lat},${sp.lng}`, tt("start.karte"))]),
          ...(sp.park_lat != null && sp.park_lng != null ? [el("div", {}, [link(`https://www.google.com/maps/dir/?api=1&destination=${sp.park_lat},${sp.park_lng}`, tt("start.zumParkplatz"))])] : []),
          el("div", { style: "color:#5b7491;font-size:11px;margin-top:6px" }, [tt("start.hinweis", { wind: text(g.wind, E), boe: text(g.boe, E), einh })]),
          ...(sp.geprueft_am ? [el("div", { style: "color:#5b7491;font-size:11px" }, [tt("start.geprueft", { datum: sp.geprueft_am.split("-").reverse().join(".") })])] : []),
        ]);
        new Popup({ maxWidth: "280px" }).setLngLat([sp.lng, sp.lat]).setDOMContent(inhalt).addTo(map);
      });
      map.on("click", "erdbeben", (e: MapMouseEvent & { features?: MapGeoJSONFeature[] }) => {
        const f = e.features?.[0];
        if (!f) return;
        const p = f.properties as Record<string, string | number>;
        const tt = (k: TextSchluessel, w?: Record<string, string | number>) => uebersetze(spracheRef.current, k, w);
        const zeile = (k: string, v: string) => el("div", {}, [el("span", { style: "color:#5b7491" }, [`${k}: `]), v]);
        const inhalt = el("div", { style: "font:13px/1.5 system-ui,sans-serif;color:#0b1b2e;min-width:170px" }, [
          el("strong", { style: "font-size:14px" }, [`🌋 ${tt("beben.titel", { m: Number(p.m).toFixed(1) })}`]),
          zeile(tt("beben.zeit"), stundeLabel(String(p.zeit).slice(0, 16), spracheRef.current)),
          ...(p.ort ? [zeile(tt("beben.ort"), String(p.ort))] : []),
          ...(Number(p.tiefe) >= 0 ? [zeile(tt("beben.tiefe"), `${Number(p.tiefe).toFixed(1)} km`)] : []),
          zeile(tt("beben.status"), tt(p.geprueft ? "beben.geprueft" : "beben.automatisch")),
          el("div", { style: "color:#5b7491;font-size:11px;margin-top:4px" }, [tt("beben.quelle")]),
        ]);
        new Popup({ maxWidth: "260px" }).setLngLat(e.lngLat).setDOMContent(inhalt).addTo(map);
      });
      setBereit(true);
    });
    return () => {
      map.remove();
      karte.current = null;
    };
  }, []);

  // Refs für Klick-Handler (Einheit, Webcams)
  useEffect(() => {
    einheitRef.current = einheit;
    camsRef.current = webcams;
    spracheRef.current = sprache;
  }, [einheit, webcams, sprache]);

  // Regionen: Namen in der gewählten Sprache, gewählte Region hervorheben
  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    const rn = (k: TextSchluessel) => uebersetze(sprache, k);
    (m.getSource("regionen") as GeoJSONSource | undefined)?.setData(regionenFlaechen(rn));
    (m.getSource("regionen-namen") as GeoJSONSource | undefined)?.setData(regionenNamen(rn));
  }, [bereit, sprache]);
  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    for (const r of REGIONEN) m.setFeatureState({ source: "regionen", id: r.id }, { aktiv: r.id === region });
  }, [bereit, region, sprache]);
  const regionWaehlen = (id: string) => {
    const m = karte.current;
    if (!m) return;
    setRegion(id);
    const eng = (box.current?.clientWidth ?? 800) < 620;
    const unten = wind && (zeigeZeit || zeigeLegende) ? 150 : 50;
    m.fitBounds(id === "ganz" ? GANZ_ISLAND : regionZoom(id), { padding: { top: schmal ? 70 : eng ? 130 : 80, bottom: unten, left: 20, right: 20 }, maxZoom: 9, duration: 900 });
  };
  useEffect(() => {
    regionRef.current = (id, zoom) => {
      selbstBewegt.current = true;
      const inRegion = region !== "" && region !== "ganz";
      // Ab Zoom 8 sind die Regionen ausgeblendet: dort führt ein Klick nur noch aus einer gewählten Region zurück
      if (inRegion && (id === region || zoom >= 8)) regionWaehlen("ganz");
      else if (id && zoom < 8) regionWaehlen(id);
    };
  });

  // Warnungen, Erdbeben und Wettersymbole
  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    const farbe = ["", "#e6b800", "#f28c28", "#d93025"];
    const geschlossen = (pg: [number, number][]) => (pg[0][0] === pg[pg.length - 1][0] && pg[0][1] === pg[pg.length - 1][1] ? pg : [...pg, pg[0]]);
    const features = (warnDaten?.warnungen ?? []).flatMap((w) => w.polygone.map((pg) => ({ type: "Feature" as const, geometry: { type: "Polygon" as const, coordinates: [geschlossen(pg)] }, properties: { stufe: w.stufe, farbe: farbe[w.stufe] } })));
    (m.getSource("warnungen") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features });
  }, [bereit, warnDaten]);
  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    const jetzt = Date.now();
    const features = (zeigeBeben ? bebenDaten ?? [] : []).map((b) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [b.lng, b.lat] },
      properties: { m: b.m, mText: b.m.toFixed(1), alterH: Math.max(0, (jetzt - Date.parse(b.zeit)) / 3600_000), zeit: b.zeit, ort: b.ort, tiefe: b.tiefe ?? -1, geprueft: b.geprueft },
    }));
    (m.getSource("erdbeben") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features });
  }, [bereit, bebenDaten, zeigeBeben]);
  // Zu nah beieinander liegende Symbole: das wichtigere (weiter oben in der Liste) bleibt, die anderen erscheinen beim Hineinzoomen
  const entzerren = useCallback(() => {
    const m = karte.current;
    if (!m) return;
    const belegt: { x: number; y: number }[] = [];
    for (const o of orteRef.current?.orte ?? []) {
      const mk = markerRef.current.get(o.id)?.marker;
      if (!mk) continue;
      const p = m.project(mk.getLngLat());
      const frei = belegt.every((b) => Math.abs(b.x - p.x) > 90 || Math.abs(b.y - p.y) > 70);
      mk.getElement().style.display = frei ? "" : "none";
      if (frei) belegt.push({ x: p.x, y: p.y });
    }
  }, []);
  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    const marker = markerRef.current;
    m.on("move", entzerren);
    return () => {
      m.off("move", entzerren);
      marker.forEach((e) => e.marker.remove());
      marker.clear();
    };
  }, [bereit, entzerren]);

  // Fenster zu einem Ort: Werte zur Zeit des Antippens
  const ortFenster = useCallback((id: string) => {
    const m = karte.current, daten = orteRef.current;
    const o = daten?.orte.find((x) => x.id === id);
    if (!m || !daten || !o) return;
    const sprache = spracheRef.current;
    const tt = (k: TextSchluessel, w?: Record<string, string | number>) => uebersetze(sprache, k, w);
    const zeit = zeitBei(windRef.current?.zeiten ?? daten.zeiten, tRef.current);
    const i = indexBei(daten.zeiten, zeit);
    if (i < 0) return;
    const grad = (x: number | null) => (x == null ? "–" : `${Math.round(x)}°`);
    const h = WETTER_STUNDE(o, i);
    const sym = wetterSymbol(h);
    const nachtBei = (z: string) => istNacht(alsMs(z), o.lat, o.lng);
    const nacht = nachtBei(zeit);
    const zeile = (k: string, v: string) => el("div", {}, [el("span", { style: "color:#5b7491" }, [`${k}: `]), v]);
    const E = einheitRef.current, einh = E === "kmh" ? "km/h" : "m/s";
    const name = (s: typeof sym, n: boolean) => tt(n && s.text === "wetter.sonnig" ? "wetter.klar" : s.text);
    const streifen = el("div", { style: "display:flex;gap:6px;margin-top:6px;overflow-x:auto" }, []);
    for (let j = Math.floor(i); j < Math.min(o.code.length, Math.floor(i) + 25); j += 3) {
      const sj = wetterSymbol(WETTER_STUNDE(o, j));
      const n = nachtBei(daten.zeiten[j]);
      const bild = symbolElement(sj, n ? mondPhase(alsMs(daten.zeiten[j])) : null, 20);
      if (sj.wind) bild.append("💨");
      streifen.append(el("div", { style: "text-align:center;font-size:11px;min-width:34px", title: name(sj, n) }, [
        el("div", { style: "color:#5b7491" }, [daten.zeiten[j].slice(11, 13)]),
        el("div", { style: "font-size:20px;line-height:1.2;display:flex;justify-content:center;align-items:center;min-height:24px" }, [bild]),
        el("div", {}, [grad(o.temp[j])]),
      ]));
    }
    const inhalt = el("div", { style: "font:13px/1.5 system-ui,sans-serif;color:#0b1b2e;min-width:210px;max-width:min(270px,75vw)" }, [
      el("strong", { style: "font-size:14px" }, [o.name]),
      el("div", { style: "font-size:15px;margin:2px 0;display:flex;gap:6px;align-items:center" }, [symbolElement(sym, nacht ? mondPhase(alsMs(zeit)) : null, 18), `${name(sym, nacht)}${sym.windText ? ` · ${tt(sym.windText)}` : ""}`]),
      el("div", { style: "color:#2f78c6;font-size:12px;font-weight:600" }, [tt("popup.prognoseFuer", { zeit: stundeLabel(zeit, sprache) })]),
      zeile(tt("popup.temperatur"), `${h.temp == null ? "–" : h.temp.toFixed(1)} °C`),
      zeile(tt("ort.niederschlag"), `${(h.regen ?? 0).toFixed(1)} mm/h${(h.schnee ?? 0) > 0.05 ? ` (${tt("ort.schnee")} ${(h.schnee ?? 0).toFixed(1)} cm/h)` : ""}`),
      zeile(tt("popup.wind"), `${h.wind == null ? "–" : text(h.wind, E)} ${einh}${h.boe == null ? "" : `, ${tt("popup.boeen")} ${text(h.boe, E)} ${einh}`}`),
      streifen,
      el("div", { style: "color:#5b7491;font-size:11px;margin-top:4px" }, [tt("ort.quelle")]),
    ]);
    new Popup({ maxWidth: "300px", offset: [0, 4] }).setLngLat([o.lng, o.lat]).setDOMContent(inhalt).addTo(m);
  }, []);

  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    const marker = markerRef.current;
    const zeit = wind ? zeitBei(wind.zeiten, t) : new Date().toISOString().slice(0, 16);
    const i = orteDaten ? indexBei(orteDaten.zeiten, zeit) : -1;
    if (!zeigeSymbole || !orteDaten || i < 0) {
      marker.forEach((e) => e.marker.remove());
      marker.clear();
      return;
    }
    const tt = (k: TextSchluessel) => uebersetze(sprache, k);
    const mond = mondPhase(alsMs(zeit));
    for (const o of orteDaten.orte) {
      const h = WETTER_STUNDE(o, i);
      const sym = wetterSymbol(h);
      const nacht = istNacht(alsMs(zeit), o.lat, o.lng);
      const grad = h.temp == null ? "–" : `${Math.round(h.temp)}°`;
      const wort = tt(nacht && sym.text === "wetter.sonnig" ? "wetter.klar" : sym.text);
      const titel = `${o.name}: ${wort}${sym.windText ? ` · ${tt(sym.windText)}` : ""}`;
      const schluessel = [titel, grad, sym.emoji, sym.stufe, sym.wind, sym.gefahr, nacht ? `${Math.round(mond.anteil * 50)}${mond.zunehmend}` : ""].join("|");
      const alt = marker.get(o.id);
      if (alt?.schluessel === schluessel) continue;
      const elt = ortElement(o.name, sym, grad, titel, nacht ? mond : null);
      elt.addEventListener("click", (ev) => { ev.stopPropagation(); if (meteoRef.current) setVorschauOrt(o.id); else ortFenster(o.id); });
      const mk = new Marker({ element: elt, anchor: "center", offset: [0, 14] }).setLngLat([o.lng, o.lat]).addTo(m);
      alt?.marker.remove();
      marker.set(o.id, { marker: mk, schluessel });
    }
    entzerren();
  }, [bereit, orteDaten, zeigeSymbole, wind, t, sprache, entzerren, ortFenster]);

  // Stationen / Webcams in die Karte schreiben
  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    const zeit = wind ? zeitBei(wind.zeiten, t) : "";
    const anzeige = prognose && t !== start ? mitPrognose(stationen, prognose, prognoseRef.current?.idx ?? new Map(), zeit) : stationen;
    (m.getSource("stationen") as GeoJSONSource | undefined)?.setData(stationenGeoJson(anzeige, einheit));
  }, [bereit, stationen, einheit, prognose, wind, t, start]);

  // Startplätze: Wind der nächsten Messstation (≤ 10 km, nicht älter als 3 h), sonst und für spätere Stunden das Modellraster
  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    for (const id of ["startplaetze", "startplaetze-text"]) m.setLayoutProperty(id, "visibility", zeigeStart ? "visible" : "none");
    if (!zeigeStart) return;
    const jetzt = Date.now(), zeit = wind ? zeitBei(wind.zeiten, t) : "";
    const brauchbar = t !== start ? [] : stationen.filter((s) => s.richtung != null && s.zeit && Math.abs(jetzt - Date.parse(/Z|[+-]\d\d:\d\d$/.test(s.zeit) ? s.zeit : `${s.zeit}Z`)) < 3 * 3600_000);
    const features = startplaetze.map((sp, i) => {
      let naechste: Station | null = null, km = 10;
      for (const s of brauchbar) {
        const d = distanzKm(sp.lat, sp.lng, s.lat, s.lng);
        if (d <= km) { km = d; naechste = s; }
      }
      let w: WindWert | null = null;
      if (naechste) w = { wind: naechste.wind, boe: naechste.boe, richtung: naechste.richtung ?? 0 };
      else if (wind) {
        const uv = windBei(wind, t, sp.lat, sp.lng);
        const zelle = Math.round((sp.lat - wind.lat0) / wind.dlat) * wind.nx + Math.round((sp.lng - wind.lng0) / wind.dlng);
        if (uv) w = { wind: Math.hypot(uv.u, uv.v), boe: wertBei([wind.boe[Math.floor(t)]?.[zelle] ?? null, wind.boe[Math.floor(t) + 1]?.[zelle] ?? null], t - Math.floor(t)), richtung: ((Math.atan2(-uv.u, -uv.v) * 180) / Math.PI + 360) % 360 };
      }
      const status = startStatus(sp.richtungen, w, grenzen(sp));
      const bildId = startBildId(sp.richtungen, status);
      if (!m.hasImage(bildId)) m.addImage(bildId, startplatzBild(sp.richtungen, START_FARBEN[status]), { pixelRatio: 2 });
      return {
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [sp.lng, sp.lat] },
        properties: { i, name: sp.name, status, bild: bildId, wind: w?.wind ?? -1, boe: w?.boe ?? -1, richtung: w?.richtung ?? 0, station: naechste?.name ?? "", km, zeit },
      };
    });
    (m.getSource("startplaetze") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features });
  }, [bereit, startplaetze, stationen, wind, t, start, zeigeStart]);

  const [druck, setDruck] = useState<DruckRaster | null>(null);
  // Laufend aktuell halten (wichtig am Handy, wo die Seite oft stundenlang offen bleibt): «Jetzt» läuft mit,
  // und alle 10 Minuten bzw. beim Zurückkehren zur Seite werden die Daten neu geholt.
  const startWert = useRef(0);
  useEffect(() => { startWert.current = start; }, [start]);
  const fehlerRef = useRef<TextSchluessel[]>([]);
  useEffect(() => { fehlerRef.current = fehler; }, [fehler]);
  useEffect(() => {
    let weg = false, zuletzt = Date.now();
    const hol = async <T,>(url: string): Promise<T | null> => {
      try { const r = await fetch(url); return r.ok ? ((await r.json()) as T) : null; } catch { return null; }
    };
    // Neue Winddaten können an einem anderen Tag beginnen: die gewählte Stunde über die Uhrzeit mitnehmen
    const jetztSetzen = (neu: WindRaster) => {
      const alt = windRef.current;
      const ab = aufSchritt(Math.max(0, indexBei(neu.zeiten, new Date().toISOString().slice(0, 16))));
      const warJetzt = Math.abs(tRef.current - startWert.current) < 1e-6;
      const gewaehlt = warJetzt || !alt ? ab : indexBei(neu.zeiten, zeitBei(alt.zeiten, tRef.current));
      startWert.current = ab;
      tRef.current = Math.max(ab, gewaehlt);
      windRef.current = neu;
      setStart(ab);
      setT(tRef.current);
    };
    const laden = async () => {
      zuletzt = Date.now();
      const [w, s, rg, og, eb, wa, dr, sp] = await Promise.all([
        hol<WindRaster>("/api/island/wind"), hol<Station[]>("/api/island/stationen"), hol<RegenRaster>("/api/island/regen"), hol<OrtePrognose>("/api/island/orte"),
        hol<{ beben: Erdbeben[] }>("/api/island/erdbeben"), hol<{ abgerufen: string; warnungen: Warnung[] }>("/api/island/warnungen"), hol<DruckRaster>("/api/island/druck"), hol<StationsPrognose>("/api/island/stationsprognose"),
      ]);
      if (weg) return;
      // Was wieder lädt, verschwindet aus der Fehlermeldung
      const wieder: [unknown, TextSchluessel][] = [[w, "karte.quelleWind"], [s, "karte.quelleStationen"], [rg, "karte.quelleRegen"], [og, "karte.quelleOrte"], [eb, "karte.quelleErdbeben"], [sp, "karte.quelleStationsprognose"]];
      setFehler((alt) => alt.filter((k) => !wieder.some(([d, q]) => d && q === k)));
      if (fehlerRef.current.includes("karte.quelleWebcams")) void hol<Webcam[]>("/api/island/webcams").then((c) => { if (c && !weg) { setWebcams(c); setFehler((alt) => alt.filter((k) => k !== "karte.quelleWebcams")); } });
      // Was gerade nicht lädt, bleibt auf dem letzten Stand
      if (s) setStationen(s);
      if (rg) setRegenDaten(rg);
      if (og) { orteRef.current = og; setOrteDaten(og); }
      if (eb) setBebenDaten(eb.beben);
      if (wa) { setWarnDaten(wa); setWarnStatus("ok"); }
      if (dr) { druckRef.current = dr; setDruck(dr); }
      if (sp) { prognoseRef.current = { p: sp, idx: indexMap(sp) }; setPrognose(sp); }
      if (w) { jetztSetzen(w); setWind(w); }
    };
    const pruefen = () => {
      if (document.hidden) return;
      // Fehlt etwas, schon nach einer Minute nochmals versuchen, sonst alle 10 Minuten
      if (Date.now() - zuletzt >= (fehlerRef.current.length ? 55_000 : 10 * 60_000)) void laden();
      else if (windRef.current) jetztSetzen(windRef.current);
    };
    const id = setInterval(pruefen, 60_000);
    document.addEventListener("visibilitychange", pruefen);
    window.addEventListener("pageshow", pruefen);
    return () => {
      weg = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", pruefen);
      window.removeEventListener("pageshow", pruefen);
    };
  }, []);

  // Stationsprognose: immer eingeschaltet, bei «Jetzt» gelten die Messwerte (vom Server 3 Stunden zwischengespeichert)
  useEffect(() => {
    let weg = false;
    fetch("/api/island/stationsprognose")
      .then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json() as Promise<StationsPrognose>; })
      .then((d) => { if (!weg) { prognoseRef.current = { p: d, idx: indexMap(d) }; setPrognose(d); } })
      .catch(() => { if (!weg) setFehler((f) => (f.includes("karte.quelleStationsprognose") ? f : [...f, "karte.quelleStationsprognose"])); });
    return () => { weg = true; };
  }, []);
  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    (m.getSource("webcams") as GeoJSONSource | undefined)?.setData(webcamsGeoJson(zeigeWebcams ? webcams : []));
  }, [bereit, webcams, zeigeWebcams]);
  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    m.setLayoutProperty("stationen", "visibility", zeigeStationen ? "visible" : "none");
    m.setLayoutProperty("stationen-text", "visibility", zeigeStationen ? "visible" : "none");
  }, [bereit, zeigeStationen]);

  // Niederschlag: Farbfläche aus dem Modellraster (gleiche Zeit wie der Wind)
  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    const ti = zeigeRegen && regenDaten && wind ? indexBei(regenDaten.zeiten, zeitBei(wind.zeiten, t)) : -1;
    if (!regenDaten || ti < 0) { ebeneAus(m, "regen"); return; }
    const t0 = Math.floor(ti + 1e-6), at = ti - t0;
    zeichneFlaeche(m, "regen", (regenCanvas.current ??= document.createElement("canvas")), regenDaten, (lat, lng) => {
      let mm = regenBei(regenDaten, t0, lat, lng);
      if (mm != null && at > 1e-6) mm += ((regenBei(regenDaten, t0 + 1, lat, lng) ?? mm) - mm) * at;
      return mm == null ? null : regenFarbe(mm);
    });
  }, [bereit, wind, regenDaten, t, zeigeRegen]);

  // Luftdruck und Wind rund um Island (DWD ICON)
  useEffect(() => {
    let weg = false;
    fetch("/api/island/druck")
      .then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json() as Promise<DruckRaster>; })
      .then((d) => { if (!weg) { druckRef.current = d; setDruck(d); } })
      .catch(() => {}); // ohne diese Daten bleibt die Karte auf Island beschränkt
    return () => { weg = true; };
  }, []);

  // Windstärke als Farbfläche (Kartenebene unter allen Symbolen); bei eingeschaltetem Regen aus, damit dieser lesbar bleibt
  const flaecheGebiet = useRef("");
  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit || !wind) return;
    const g = rasterGrenzen(druck?.u ? DRUCK_GITTER : wind);
    const cv = (flaecheCanvas.current ??= document.createElement("canvas"));
    windBild(cv, g, (lat, lng) => windUeberall(wind, druck, t, lat, lng));
    const gebiet = `${g.west},${g.sued},${g.ost},${g.nord}`;
    if (!m.getLayer("windflaeche")) {
      m.addSource("windflaeche", { type: "canvas", canvas: cv, coordinates: windBildEcken(g), animate: false });
      m.addLayer({ id: "windflaeche", type: "raster", source: "windflaeche", paint: { "raster-fade-duration": 0 } }, m.getLayer("isobaren") ? "isobaren" : "warnungen-flaeche");
    }
    const quelle = m.getSource("windflaeche") as CanvasSource | undefined;
    if (quelle && flaecheGebiet.current !== gebiet) { quelle.setCoordinates(windBildEcken(g)); flaecheGebiet.current = gebiet; }
    bildHochladen(m, "windflaeche");
    m.setLayoutProperty("windflaeche", "visibility", zeigeWind && !zeigeRegen && !zeigeWolken && !(zeigeNordlicht && nacht.dunkel) ? "visible" : "none");
  }, [bereit, wind, druck, t, zeigeWind, zeigeRegen, zeigeNordlicht, nacht.dunkel, zeigeWolken]);

  // Isobaren wie auf der Karte des Wetterdienstes; beim Abspielen im Halbstunden-Takt, damit die Zahlen nicht flackern
  const isoZeit = wind ? zeitBei(wind.zeiten, Math.round(t * 2) / 2) : "";
  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit || !druck) return;
    const i = indexBei(druck.zeiten, isoZeit);
    const daten = {
      type: "FeatureCollection" as const,
      features: (i < 0 || !zeigeIsobaren ? [] : isobaren(druck, i)).map((l) => ({ type: "Feature" as const, properties: { hpa: `${l.hpa}` }, geometry: { type: "LineString" as const, coordinates: l.punkte } })),
    };
    const quelle = m.getSource("isobaren") as GeoJSONSource | undefined;
    if (quelle) { quelle.setData(daten); return; }
    m.addSource("isobaren", { type: "geojson", data: daten, attribution: "DWD ICON (hPa)" });
    m.addLayer({ id: "isobaren", type: "line", source: "isobaren", paint: { "line-color": "#22304a", "line-width": 1.2, "line-opacity": 0.6 } }, "warnungen-flaeche");
    m.addLayer({ id: "isobaren-text", type: "symbol", source: "isobaren", layout: { "symbol-placement": "line", "text-field": ["get", "hpa"], "text-font": ["Noto Sans Bold"], "text-size": 11, "symbol-spacing": 260 }, paint: { "text-color": "#22304a", "text-halo-color": "#ffffff", "text-halo-width": 1.8 } }, "warnungen-flaeche");
  }, [bereit, druck, isoZeit, zeigeIsobaren]);

  // Hoch- und Tiefdruck: grosse Buchstaben; liegt ein Zentrum ausserhalb, steht es mit Pfeil am Rand
  useEffect(() => {
    const m = karte.current, box = druckBox.current;
    if (!BUCHSTABEN_ZEIGEN || !m || !box || !bereit || !druck || !wind) return;
    const i = indexBei(druck.zeiten, zeitBei(wind.zeiten, t));
    const zentren = i < 0 ? [] : druckZentren(druck, i);
    // Zentren den bisherigen Buchstaben zuordnen, damit eine Verschiebung beim Abspielen erhalten bleibt
    const frei = [...druckSpuren.current];
    const spuren = zentren.map((z) => {
      const k = frei.findIndex((q) => q.art === z.art && Math.abs(q.lat - z.lat) < 8 && Math.abs(q.lng - z.lng) < 16);
      const spur = k >= 0 ? frei.splice(k, 1)[0] : { art: z.art, lat: z.lat, lng: z.lng, dx: 0, dy: 0, el: ziehbar((e, dx, dy) => {
        const q = druckSpuren.current.find((x) => x.el === e);
        if (q) { q.dx += dx; q.dy += dy; druckNeu.current(); }
      }) };
      spur.lat = z.lat; spur.lng = z.lng;
      return { z, spur };
    });
    frei.forEach((q) => q.el.remove());
    druckSpuren.current = spuren.map((x) => x.spur);
    const zeichnen = () => {
      const { clientWidth: B, clientHeight: H } = m.getContainer();
      // Innerer Bereich für die Randhinweise: frei von Schaltflächen und Zeitleiste
      const l = 40, r = B - 40, o = Math.min(190, H * 0.3), u = H - Math.min(150, H * 0.22);
      const mx = (l + r) / 2, my = (o + u) / 2;
      const belegt: { x: number; y: number }[] = [];
      for (const { z, spur } of spuren) {
        const p = m.project([z.lng, z.lat]);
        let { x, y } = p, pfeil: number | null = null;
        if (x < 0 || y < 0 || x > B || y > H) {
          const dx = x - mx, dy = y - my;
          const f = Math.min((r - mx) / Math.abs(dx || 1e-9), (u - my) / Math.abs(dy || 1e-9));
          x = mx + dx * f; y = my + dy * f; pfeil = Math.atan2(dy, dx);
          if (belegt.some((q) => Math.abs(q.x - x) < 70 && Math.abs(q.y - y) < 55)) { spur.el.remove(); continue; }
        }
        belegt.push({ x, y });
        const bild = druckElement(uebersetze(sprache, z.art === "hoch" ? "karte.druckHoch" : "karte.druckTief"), z.art === "hoch" ? "#1556b0" : "#c5221f", z.hpa, pfeil);
        bild.style.position = "static";
        bild.style.transform = "none";
        spur.el.replaceChildren(bild);
        spur.el.style.left = `${Math.max(20, Math.min(B - 20, x + spur.dx))}px`;
        spur.el.style.top = `${Math.max(30, Math.min(H - 30, y + spur.dy))}px`;
        if (spur.el.parentNode !== box) box.append(spur.el);
      }
    };
    // Beim Zoomen gilt wieder die berechnete Lage
    const zurueck = () => druckSpuren.current.forEach((q) => { q.dx = 0; q.dy = 0; });
    druckNeu.current = zeichnen;
    zeichnen();
    m.on("zoomstart", zurueck);
    m.on("move", zeichnen);
    m.on("resize", zeichnen);
    return () => { m.off("zoomstart", zurueck); m.off("move", zeichnen); m.off("resize", zeichnen); };
  }, [bereit, druck, wind, t, sprache]);

  // Windpartikel
  useEffect(() => {
    const cv = canvas.current;
    const m = karte.current;
    if (!cv || !m || !bereit) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const reduziert = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, raf = 0, bewegt = false;
    type P = { x: number; y: number; alter: number; leben: number };
    let ps: P[] = [];
    const neu = (): P => ({ x: Math.random() * w, y: Math.random() * h, alter: 0, leben: 60 + Math.random() * 90 });
    const gross = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ps = Array.from({ length: Math.min(3200, Math.round((w * h) / 380)) }, neu);
    };
    gross();
    const ro = new ResizeObserver(gross);
    ro.observe(cv);
    const start = () => { bewegt = true; ctx.clearRect(0, 0, w, h); };
    const ende = () => { bewegt = false; ps = ps.map(neu); };
    m.on("movestart", start);
    m.on("moveend", ende);
    const K = 0.2; // Pixel pro Bild und m/s
    const bild = () => {
      raf = requestAnimationFrame(bild);
      const wr = windRef.current;
      if (!wr || bewegt || document.hidden || !zeigeWindRef.current) {
        if (!zeigeWindRef.current) ctx.clearRect(0, 0, w, h);
        return;
      }
      // Gedrehte oder geneigte Karte (3D): Zugrichtung mitdrehen und in die Tiefe verkürzen.
      // Die Lage kommt ohne Gelände aus der Kartenebene, das Auslesen des Geländes wäre für tausende Partikel zu langsam.
      const dreh = (m.getBearing() * Math.PI) / 180, cos = Math.cos(dreh), sin = Math.sin(dreh), tiefe = Math.cos((m.getPitch() * Math.PI) / 180);
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = "round";
      ctx.lineWidth = 1.5;
      const dunkel = dunkelRef.current, lang = dunkel ? 9 : 6;
      const eimer: [number, number, number, number][][] = FARBEN.map(() => []);
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        const ll = m.transform.screenPointToLocation(new Point(p.x, p.y));
        const wv = windUeberall(wr, druckRef.current, tRef.current, ll.lat, ll.lng);
        if (!wv || p.alter > p.leben) { ps[i] = neu(); continue; }
        const dx = (wv.u * cos - wv.v * sin) * K, dy = -(wv.u * sin + wv.v * cos) * K * tiefe;
        const sp = Math.hypot(wv.u, wv.v);
        eimer[klasse(sp)].push([p.x - dx * lang, p.y - dy * lang, p.x, p.y]);
        if (!reduziert) { p.x += dx; p.y += dy; p.alter++; } else p.alter += 4;
        if (p.x < -10 || p.y < -10 || p.x > w + 10 || p.y > h + 10) ps[i] = neu();
      }
      ctx.globalAlpha = dunkel ? 0.45 : 0.85;
      eimer.forEach((seg, k) => {
        if (!seg.length) return;
        ctx.strokeStyle = dunkel ? "#0b1b2e" : FARBEN[k];
        ctx.beginPath();
        for (const s of seg) { ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); }
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(bild);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      m.off("movestart", start);
      m.off("moveend", ende);
    };
  }, [bereit]);

  // Vollbild: zuerst die Fullscreen-API (auch mit webkit-Präfix), sonst Ersatz über die ganze Seite
  useEffect(() => {
    const f = () => {
      const d = document as Document & { webkitFullscreenElement?: Element | null };
      setVollbild((d.fullscreenElement ?? d.webkitFullscreenElement) === huelle.current);
      setTimeout(() => karte.current?.resize(), 80);
    };
    document.addEventListener("fullscreenchange", f);
    document.addEventListener("webkitfullscreenchange", f);
    return () => {
      document.removeEventListener("fullscreenchange", f);
      document.removeEventListener("webkitfullscreenchange", f);
    };
  }, []);
  useEffect(() => {
    setTimeout(() => karte.current?.resize(), 80);
    if (!notVollbild) return;
    const taste = (e: KeyboardEvent) => { if (e.key === "Escape") setNotVollbild(false); };
    const alt = document.body.style.overflow;
    const altFarben = [document.documentElement.style.background, document.body.style.background];
    document.body.style.overflow = "hidden";
    document.documentElement.style.background = MEER;
    document.body.style.background = MEER;
    document.addEventListener("keydown", taste);
    return () => {
      document.body.style.overflow = alt;
      [document.documentElement.style.background, document.body.style.background] = altFarben;
      document.removeEventListener("keydown", taste);
    };
  }, [notVollbild]);
  // Kartenmitte auf den frei sichtbaren Bereich legen (ohne Kamera- und Browserleiste), auch nach Drehen oder Aufklappen
  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    const f = () => {
      const px = (ecke: string, seite: "top" | "right" | "bottom" | "left") => {
        const el = m.getContainer().querySelector(`.maplibregl-ctrl-${ecke}`);
        return el ? parseFloat(getComputedStyle(el)[seite]) || 0 : 0;
      };
      m.setPadding({ top: px("top-left", "top"), left: px("top-left", "left"), right: px("bottom-right", "right"), bottom: px("bottom-right", "bottom") });
    };
    f();
    m.on("resize", f);
    return () => { m.off("resize", f); };
  }, [bereit, vollbild]);
  const vollbildUmschalten = () => {
    const d = document as Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
    const h = huelle.current as (HTMLDivElement & { webkitRequestFullscreen?: () => void }) | null;
    if (notVollbild) { setNotVollbild(false); return; }
    if (d.fullscreenElement || d.webkitFullscreenElement) {
      if (d.exitFullscreen) d.exitFullscreen().catch(() => {});
      else d.webkitExitFullscreen?.();
      return;
    }
    const ersatz = () => setNotVollbild(true);
    try {
      if (h?.requestFullscreen) h.requestFullscreen().catch(ersatz);
      else if (h?.webkitRequestFullscreen) h.webkitRequestFullscreen();
      else ersatz();
    } catch { ersatz(); }
  };

  const max = letzteStunde;
  const [reglerVon, reglerBis] = skala === "tag" ? tagesFenster(t, start, max) : [start, max];
  const datum = (i: number) => (wind ? new Date(`${zeitBei(wind.zeiten, i)}Z`).toLocaleDateString(FORMAT_LOCALE[sprache], { weekday: "short", day: "numeric", month: "numeric", timeZone: "UTC" }) : "");
  const jetztLabel = wind ? stundeLabel(zeitBei(wind.zeiten, t), sprache) : "";
  const knopf = (aktiv: boolean): React.CSSProperties => ({ border: `1px solid ${aktiv ? "#2f78c6" : "#c6d6e6"}`, background: aktiv ? "#2f78c6" : "#fff", color: aktiv ? "#fff" : "#0b1b2e", borderRadius: 999, padding: "6px 12px", fontSize: 13, fontWeight: 600, cursor: "pointer" });

  // Zur nächsten oder vorherigen vollen Stunde, begrenzt auf die Zeitleiste
  const stundenSchritt = (richtung: 1 | -1) => {
    setSpielt(false);
    setT((x) => Math.max(start, Math.min(max, richtung > 0 ? Math.floor(x + 1e-6) + 1 : Math.ceil(x - 1e-6) - 1)));
  };
  // Einzelpfeil: ein Schritt des Reglers (5 Minuten)
  const einSchritt = (richtung: 1 | -1) => {
    setSpielt(false);
    setT((x) => Math.max(start, Math.min(max, aufSchritt(x + richtung / SCHRITTE_PRO_STUNDE))));
  };
  // \uFE0E: Pfeile als Text statt als Emoji (iPhone)
  const schrittKnopf: React.CSSProperties = { ...knopf(false), flex: "none", width: 34, height: 32, padding: 0, fontSize: 12, letterSpacing: -1, touchAction: "manipulation" };

  const hinweisStil: React.CSSProperties = { alignSelf: "flex-start", maxWidth: "100%", background: "rgba(255,255,255,0.96)", color: "#0b1b2e", borderRadius: 12, padding: "4px 10px", fontSize: 12, fontWeight: 600, boxShadow: "0 1px 4px rgba(0,0,0,.3)" };

  const leiste = (
      <div style={{ display: "flex", flexWrap: schmal ? "wrap-reverse" : "wrap", alignItems: "center", gap: 6 }}>
        <Griff name={schmal ? "leiste" : "knoepfe"} text={tx("karte.verschieben")} />
        {schmal && (
          <button type="button" style={knopf(false)} aria-expanded={menueOffen} aria-controls="ik-menue" onClick={() => setMenueOffen((v) => !v)}>{menueOffen ? tx("karte.menueAus") : tx("karte.menueAn")}</button>
        )}
        {/* Play/Pause sitzt auf der Zeitleiste; hier nur, damit eine laufende Animation ohne Zeitleiste anhaltbar bleibt */}
        {einstellungen.kAbspielen && wind && letzteStunde > start && spielt && !zeigeZeit && (
          <button type="button" style={knopf(spielt)} onClick={() => setSpielt((v) => !v)}>{spielt ? tx("karte.pause") : tx("karte.abspielen")}</button>
        )}
        {einstellungen.kGanzIsland && (
          <button type="button" style={knopf(false)} onClick={() => { selbstBewegt.current = true; regionWaehlen("ganz"); }}>{tx("region.ganz")}</button>
        )}
        {wind && (spielt || t !== start) && !zeigeZeit && (
          <button type="button" style={{ ...knopf(false), fontVariantNumeric: "tabular-nums" }} title={tx("karte.zurueckJetzt")} aria-label={`${jetztLabel}, ${tx("karte.zurueckJetzt")}`} onClick={() => { setSpielt(false); setT(start); }}>🕒 {jetztLabel} ✕</button>
        )}
        {!versteckt && (
        // Am Handy ein aufklappbares Menü, sonst stehen die Knöpfe nebeneinander
        <div id="ik-menue" style={schmal ? MENUE_STIL : { display: "contents" }} onClick={(e) => { if (schmal && (e.target as HTMLElement).closest("button")) setMenueOffen(false); }}>
        {einstellungen.wetterkarten && (
          <button type="button" style={knopf(false)} onClick={() => { const m = karte.current; if (!m) return; setSpielt(false); const c = m.getCenter(); setWetterkarten({ lat: c.lat, lng: c.lng, zoom: Math.max(3, Math.min(11, Math.round(m.getZoom()))) }); }}>{tx("karte.wetterkarten")}</button>
        )}
        {einstellungen.kStandort && (
          <button type="button" style={knopf(standortAn)} aria-pressed={standortAn} onClick={() => { standortVonHand.current = true; setStandortStatus(""); setStandortAn((v) => !v); }}>{tx("karte.standort")}{standortStatus === "sucht" ? " …" : ""}</button>
        )}
        {einstellungen.kWind && (
          <button type="button" style={knopf(zeigeWind)} aria-pressed={zeigeWind} onClick={() => setZeigeWind((v) => !v)}>{tx("karte.wind")}</button>
        )}
        {einstellungen.kRegen && regenDaten && (
          <button type="button" style={knopf(zeigeRegen)} aria-pressed={zeigeRegen} onClick={() => setZeigeRegen((v) => !v)}>{tx("karte.regen")}</button>
        )}
        {einstellungen.kStationen && (
          <button type="button" style={knopf(zeigeStationen)} aria-pressed={zeigeStationen} onClick={() => setZeigeStationen((v) => !v)}>{tx("karte.stationen")}{stationen.length ? ` (${stationen.length})` : ""}</button>
        )}
        {einstellungen.kStartplaetze && startplaetze.length > 0 && <button type="button" style={knopf(zeigeStart)} aria-pressed={zeigeStart} onClick={() => setZeigeStart((v) => !v)}>{tx("karte.startplaetze")} ({startplaetze.length})</button>}
        {einstellungen.kWetter && orteDaten && (
          <button type="button" style={knopf(zeigeSymbole)} aria-pressed={zeigeSymbole} onClick={() => setZeigeSymbole((v) => !v)}>{tx("karte.symbole")}</button>
        )}
        {einstellungen.kZeitleiste && (
          <button
            type="button"
            style={knopf(zeigeZeit)}
            aria-pressed={zeigeZeit}
            onClick={() => {
              // Beim Ausblenden zurück auf «jetzt», damit die Karte nicht auf einer alten Stunde stehen bleibt.
              if (zeigeZeit) { setSpielt(false); setT(start); setZeigeVorschau(false); }
              setZeigeZeit((v) => !v);
            }}
          >
            {tx("karte.zeitleiste")}
          </button>
        )}
        {einstellungen.kPrognose && orteDaten && wind && (
          <button type="button" style={knopf(zeigeVorschau)} aria-pressed={zeigeVorschau} onClick={() => {
            // Die Prognose braucht die Zeitleiste und zeigt auch die Symbole auf der Karte
            if (!zeigeVorschau) { setZeigeZeit(true); setZeigeSymbole(true); }
            setZeigeVorschau((v) => !v);
          }}>{tx("karte.prognose")}</button>
        )}
        {einstellungen.kLegende && (
          <button type="button" style={knopf(zeigeLegende)} aria-pressed={zeigeLegende} onClick={() => setZeigeLegende((v) => !v)}>{tx("karte.legendeKnopf")}</button>
        )}
        {einstellungen.kSchatten && (
          <button type="button" style={knopf(zeigeSchatten)} aria-pressed={zeigeSchatten} onClick={() => setZeigeSchatten((v) => !v)}>{tx("karte.schatten")}</button>
        )}
        {einstellungen.kNordlicht && (
          <button type="button" style={knopf(zeigeNordlicht)} aria-pressed={zeigeNordlicht} onClick={() => setZeigeNordlicht((v) => !v)}>{tx("karte.nordlicht")}</button>
        )}
        {einstellungen.kStrassen && (
          <button type="button" style={knopf(zeigeStrassen)} aria-pressed={zeigeStrassen} onClick={() => setZeigeStrassen((v) => !v)}>{tx("karte.strassen")}</button>
        )}
        {einstellungen.kWolken && (
          <button type="button" style={knopf(zeigeWolken)} aria-pressed={zeigeWolken} onClick={() => setZeigeWolken((v) => !v)}>{tx("karte.wolken")}</button>
        )}
        {einstellungen.kSatellit && (
          <button type="button" style={knopf(zeigeSatellit)} aria-pressed={zeigeSatellit} onClick={() => setZeigeSatellit((v) => !v)}>{tx("karte.satellit")}</button>
        )}
        {einstellungen.k3d && (
          <button type="button" style={knopf(zeige3d)} aria-pressed={zeige3d} onClick={() => { selbstBewegt.current = true; if (!zeige3d) setRegion(""); setZeige3d((v) => !v); }}>{tx("karte.ansicht3d")}</button>
        )}
        {einstellungen.kMeteogramm && orteDaten && (
          <button type="button" style={knopf(zeigeMeteo)} aria-pressed={zeigeMeteo} onClick={() => { if (!zeigeMeteo) setZeigeZeit(true); setZeigeMeteo((v) => !v); }}>{tx("karte.meteogramm")}</button>
        )}
        {einstellungen.kWebcams && (
          <button type="button" style={knopf(zeigeWebcams)} aria-pressed={zeigeWebcams} onClick={() => setZeigeWebcams((v) => !v)}>{tx("karte.webcams")}</button>
        )}
        {einstellungen.kErdbeben && (
          <button type="button" style={knopf(zeigeBeben)} aria-pressed={zeigeBeben} onClick={() => setZeigeBeben((v) => !v)}>{tx("karte.erdbeben")}</button>
        )}
        {einstellungen.kIsobaren && (
          <button type="button" style={knopf(zeigeIsobaren)} aria-pressed={zeigeIsobaren} onClick={() => setZeigeIsobaren((v) => !v)}>{tx("karte.isobaren")}</button>
        )}
        {einstellungen.kWarnungen && (
          <button type="button" style={knopf(zeigeWarnungen)} aria-pressed={zeigeWarnungen} onClick={() => setZeigeWarnungen((v) => !v)}>{tx("karte.warnungen")}</button>
        )}
        {einstellungen.kEinheit && (
          <button type="button" style={knopf(false)} onClick={() => setEinheit((e) => (e === "kmh" ? "ms" : "kmh"))} aria-label={tx("karte.einheit")}>{einheit === "kmh" ? "km/h" : "m/s"}</button>
        )}
        <button type="button" style={knopf(false)} onClick={anordnungZuruecksetzen}>{tx("karte.anordnung")}</button>
        {einstellungen.kVollbild && (
          <button type="button" style={knopf(false)} onClick={vollbildUmschalten}>{vollbild ? tx("karte.vollbildEnde") : tx("karte.vollbild")}</button>
        )}
        </div>
        )}
      </div>
  );

  return (
    <div ref={huelle} className={`ik-karte${vollbild ? " ik-randlos" : ""}${notVollbild ? " ik-seite" : ""}${versteckt ? " ik-versteckt" : ""}`} style={{ position: notVollbild ? "fixed" : "relative", ...(notVollbild ? { top: 0, left: 0, right: 0, zIndex: 5000 } : {}), background: vollbild ? MEER : "#dbe8ee", borderRadius: vollbild ? 0 : 18, overflow: "hidden", border: vollbild ? 0 : "1px solid rgba(255,255,255,0.15)", ...(vollbild ? {} : { height: "min(78vh, 720px)", minHeight: 460 }) }}>
      <style>{RAND_CSS}</style>
      <div ref={box} style={{ position: "absolute", inset: 0 }} aria-label={tx("karte.aria")} />
      <canvas ref={canvas} aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />
      {wetterkarten && <Wetterkarten {...wetterkarten} tx={tx} schliessen={() => setWetterkarten(null)} />}
      <div ref={druckBox} aria-hidden="true" style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }} />

      {/* oben: am Computer die Knöpfe, überall die Meldungen */}
      <div data-block="oben" style={{ position: "absolute", top: `calc(${echtVollbild && schmal ? 56 : 10}px + var(--s-t))`, left: "calc(10px + var(--s-l))", display: "flex", flexDirection: "column", gap: 6, maxWidth: "calc(100% - 70px - var(--s-l) - var(--s-r))" }}>
      {!schmal && leiste}
      <div className="ik-felder" style={{ display: "flex", alignItems: "flex-start", gap: 6 }}>
        {schmal && <Griff name="oben" text={tx("karte.verschieben")} />}
        <div className="ik-inhalt" style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
      {(standortStatus === "verweigert" || standortStatus === "ausserhalb" || standortStatus === "fehler") && (
        <div role="status" style={{ alignSelf: "flex-start", maxWidth: "100%", background: "#fff3e0", color: "#7a4300", border: "1px solid #f0c27a", borderRadius: 12, padding: "5px 10px", fontSize: 12, fontWeight: 600, boxShadow: "0 1px 4px rgba(0,0,0,.2)" }}>
          📍 {tx(standortStatus === "verweigert" ? "karte.standortVerweigert" : standortStatus === "ausserhalb" ? "karte.standortAusserhalb" : "karte.standortFehler")}
        </div>
      )}
      {zeigeWarnungen && <Warndreiecke warnungen={warnDaten?.warnungen ?? []} vedurFehlt={warnStatus === "fehler"} sprache={sprache} tx={tx} />}
        {zeige3d && zeigeLegende && <div role="status" style={hinweisStil}>{tx("karte.hinweis3d", { faktor: hoehenFaktor.toLocaleString(FORMAT_LOCALE[sprache]) })}</div>}
        {wolkenAn && (zeigeLegende || wolkenStand.fehlt || wolkenStand.laedt || wolkenStand.ohneZeit) && (
          <div role="status" style={hinweisStil}>{tx(wolkenStand.fehlt ? "wolken.fehlt" : wolkenStand.laedt ? "wolken.laedt" : wolkenStand.ohneZeit ? "wolken.ohneZeit" : "wolken.quelle")}
            {!wolkenStand.fehlt && !wolkenStand.laedt && !wolkenStand.ohneZeit && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 3, marginLeft: 6 }}>
                <span style={{ fontWeight: 400 }}>0</span>
                <span style={{ width: 70, height: 9, borderRadius: 4, border: "1px solid #c6d6e6", background: verlaufCss(WOLKEN_LEGENDE.map(wolkenFarbe)) }} />
                <span style={{ fontWeight: 400 }}>100 %</span>
              </span>
            )}</div>
        )}
      {/* Sonnenwind jetzt: negatives Bz und hohes Tempo begünstigen Nordlicht */}
      {zeigeNordlicht && nacht.sonnenwind && (
        <div role="status" style={hinweisStil}>
          🛰 {tx("nordlicht.sonnenwind", { bz: nacht.sonnenwind.bz?.toFixed(1) ?? "–", tempo: nacht.sonnenwind.tempo == null ? "–" : Math.round(nacht.sonnenwind.tempo), zeit: new Date(nacht.sonnenwind.zeit).toISOString().slice(11, 16) })}
          {zeigeLegende && <span style={{ fontWeight: 400 }}> · {tx(nacht.ovation ? "nordlicht.ovation" : "nordlicht.nurKp")}</span>}
        </div>
      )}
      {zeigeNordlicht && (zeigeLegende || nacht.fehlt || !nacht.dunkel || nacht.kp == null) && (
        <div role="status" style={hinweisStil}>{nacht.fehlt ? tx("nordlicht.fehlt") : !nacht.dunkel ? tx("nordlicht.hell") : nacht.kp == null ? tx("nordlicht.ohneKp") : tx(istStark(nacht.kp) ? "nordlicht.kpStark" : "nordlicht.kp", { kp: Math.round(nacht.kp) })}
          {!nacht.fehlt && nacht.dunkel && <span style={{ display: "inline-flex", gap: 2, marginLeft: 6, verticalAlign: "middle" }}>{nordlichtStufen(nacht.kp).map((f, n) => <span key={n} style={quadrat(f)} />)}</span>}</div>
      )}
      {zeigeStrassen && !versteckt && (zeigeLegende || strassen.fehlt || strassen.laedt) && (
        <div role="status" style={hinweisStil}>
          {strassen.fehlt ? tx("strasse.fehlt") : strassen.laedt ? tx("strasse.laedt") : ([1, 2, 3, 4, 5, 6, 7, 8, 9, 0] as const).map((n) => (
            <span key={n} style={{ display: "inline-flex", alignItems: "center", gap: 4, marginRight: 8, whiteSpace: "nowrap" }}>
              <span style={{ width: 16, height: 7, borderRadius: 4, boxSizing: "border-box", background: STRASSEN_FARBEN[n], border: `1.5px solid ${STRASSEN_RAENDER[n]}` }} />{tx(`strasse.legende${n}`)}
            </span>
          ))}
        </div>
      )}
        </div>
      </div>
      </div>

      {/* Zeitleiste und Legende (beides ausblendbar, damit mehr Karte zu sehen ist) */}
      {/* unten: am Handy und Tablet die Knopfleiste, darunter Zeitleiste, Prognose, Meteogramm und Legende */}
      <div className="ik-unten" style={{ position: "absolute", left: "calc(10px + var(--s-l))", right: "calc(10px + var(--s-r))", top: "calc(60px + var(--s-t))", bottom: "calc(26px + var(--s-b))", display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: 6, pointerEvents: "none", zIndex: (schmal && menueOffen) || (zeigeMeteo && meteoGross) ? 4 : undefined }}>
      {schmal && <div data-block="leiste" style={{ alignSelf: "flex-start", maxWidth: "100%" }}>{leiste}</div>}
      {(!wind || zeigeZeit || zeigeLegende || zeigeMeteo) && !(schmal && menueOffen) && (
      <div data-block="zeit" style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4, minHeight: 0, width: zeigeMeteo && meteoGross ? "100%" : zeigeVorschau || zeigeMeteo ? "max(50%, min(540px, 100%))" : "max(50%, min(360px, 100%))" }}>
      <Griff name="zeit" text={tx("karte.verschieben")} />
      <div style={{ alignSelf: "stretch", minHeight: 0, overflowY: "auto", background: "rgba(255,255,255,0.93)", borderRadius: 10, padding: "4px 8px", lineHeight: 1.3, boxShadow: "0 4px 18px rgba(0,0,0,0.25)", color: "#0b1b2e" }}>
        {wind && zeigeZeit ? (
          <>
            {zeigeMeteo && orteDaten && (() => {
              const ort = orteDaten.orte.find((o) => o.id === vorschauOrt) ?? naechsterOrt(orteDaten.orte, mitte.lat, mitte.lng);
              return ort ? <Meteogramm orte={orteDaten.orte} ort={ort} auswahl={vorschauOrt} setAuswahl={setVorschauOrt} zeit={kartenZeit} windText={(v) => text(v, einheit)} einheit={einheit === "kmh" ? "km/h" : "m/s"} locale={FORMAT_LOCALE[sprache]} tx={tx} gross={meteoGross} setGross={setMeteoGross} /> : null;
            })()}
            {zeigeVorschau && orteDaten && (
              <Prognoseleiste daten={orteDaten} ab={Math.floor(indexBei(orteDaten.zeiten, zeitBei(wind.zeiten, t)) + 1e-6)} auswahl={vorschauOrt} mitte={mitte} setAuswahl={setVorschauOrt} windText={(v) => (v == null ? "–" : text(v, einheit))} einheit={einheit === "kmh" ? "km/h" : "m/s"} locale={FORMAT_LOCALE[sprache]} tx={tx} />
            )}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, fontSize: 11 }}>
              <strong style={{ minWidth: 0 }}>{tx("karte.uhr", { zeit: jetztLabel })} {zeigeLegende && <span style={{ fontWeight: 400, color: "#5b7491" }}>{tx("karte.zeitHinweis")}</span>}</strong>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 3, flex: "none" }}>
                <button type="button" disabled={tempo === TEMPI[0]} onClick={() => setTempo((v) => TEMPI[Math.max(0, TEMPI.indexOf(v) - 1)])} aria-label={tx("karte.langsamer")} title={tx("karte.langsamer")} style={{ ...knopf(false), padding: "1px 7px", fontSize: 11, opacity: tempo === TEMPI[0] ? 0.4 : 1 }}>−</button>
                <span style={{ minWidth: 24, textAlign: "center", fontVariantNumeric: "tabular-nums" }}>{tempo === 0.5 ? "½" : tempo}×</span>
                <button type="button" disabled={tempo === TEMPI[TEMPI.length - 1]} onClick={() => setTempo((v) => TEMPI[Math.min(TEMPI.length - 1, TEMPI.indexOf(v) + 1)])} aria-label={tx("karte.schneller")} title={tx("karte.schneller")} style={{ ...knopf(false), padding: "1px 7px", fontSize: 11, opacity: tempo === TEMPI[TEMPI.length - 1] ? 0.4 : 1 }}>+</button>
                <button type="button" onClick={() => { setSpielt(false); setT(start); }} style={{ ...knopf(t === start), padding: "1px 8px", fontSize: 11 }}>{tx("karte.jetzt")}</button>
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4, margin: "3px 0" }}>
              {einstellungen.kAbspielen && letzteStunde > start && (
                <button type="button" onClick={() => setSpielt((v) => !v)} aria-label={tx(spielt ? "karte.pause" : "karte.abspielen")} title={tx(spielt ? "karte.pause" : "karte.abspielen")} style={{ ...schrittKnopf, ...knopf(true), width: 38, height: 32, padding: 0, marginRight: 2 }}>{spielt ? "❚❚" : "▶\uFE0E"}</button>
              )}
              <button type="button" disabled={t <= start} onClick={() => stundenSchritt(-1)} aria-label={tx("karte.stundeZurueck")} title={tx("karte.stundeZurueck")} style={{ ...schrittKnopf, opacity: t <= start ? 0.4 : 1 }}>{"◀\uFE0E◀\uFE0E"}</button>
              <button type="button" disabled={t <= start} onClick={() => einSchritt(-1)} aria-label={tx("karte.schrittZurueck")} title={tx("karte.schrittZurueck")} style={{ ...schrittKnopf, opacity: t <= start ? 0.4 : 1 }}>{"◀\uFE0E"}</button>
              <input type="range" min={0} max={Math.round((reglerBis - reglerVon) * SCHRITTE_PRO_STUNDE)} step={1} value={Math.round((t - reglerVon) * SCHRITTE_PRO_STUNDE)} onChange={(e) => { setSpielt(false); setT(aufSchritt(reglerVon + Number(e.target.value) / SCHRITTE_PRO_STUNDE)); }} aria-label={tx("karte.stunde")} style={{ flex: 1, minWidth: 0, height: 30, margin: 0 }} />
              <button type="button" disabled={t >= max} onClick={() => einSchritt(1)} aria-label={tx("karte.schrittVor")} title={tx("karte.schrittVor")} style={{ ...schrittKnopf, opacity: t >= max ? 0.4 : 1 }}>{"▶\uFE0E"}</button>
              <button type="button" disabled={t >= max} onClick={() => stundenSchritt(1)} aria-label={tx("karte.stundeVor")} title={tx("karte.stundeVor")} style={{ ...schrittKnopf, opacity: t >= max ? 0.4 : 1 }}>{"▶\uFE0E▶\uFE0E"}</button>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, fontSize: 11 }}>
              <span role="group" aria-label={tx("karte.skala")} style={{ display: "inline-flex", gap: 3, flex: "none" }}>
                {(["tag", "woche"] as const).map((k) => (
                  <button key={k} type="button" aria-pressed={skala === k} onClick={() => setSkala(k)} style={{ ...knopf(skala === k), padding: "2px 10px", fontSize: 11 }}>{tx(k === "tag" ? "karte.skalaTag" : "karte.skalaWoche")}</button>
                ))}
              </span>
              <span style={{ color: "#5b7491", textAlign: "right", minWidth: 0 }}>{skala === "tag" ? `${datum(reglerVon)} ${zeitBei(wind.zeiten, reglerVon).slice(11)} – ${datum(reglerBis)} ${zeitBei(wind.zeiten, reglerBis).slice(11)}` : `${datum(reglerVon)} – ${datum(reglerBis)}`}</span>
            </div>
          </>
        ) : !wind ? (
          <div style={{ fontSize: 13, color: "#5b7491" }}>{fehler.length ? tx("karte.keinWind") : tx("karte.windLaedt")}</div>
        ) : null}
        {zeigeLegende && (
        <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 9, color: "#33506f", flexWrap: "wrap" }}>
          <span>{tx("karte.staerke", { einheit: einheit === "kmh" ? "km/h" : "m/s" })}</span>
          {FARBEN.map((f, i) => (
            <span key={f} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 9, height: 6, borderRadius: 4, background: f, display: "inline-block" }} />
              {i === 0 ? `<${text(GRENZEN[0], einheit)}` : i === FARBEN.length - 1 ? `>${text(GRENZEN[i - 1], einheit)}` : `${text(GRENZEN[i - 1], einheit)}–${text(GRENZEN[i], einheit)}`}
            </span>
          ))}
          <span style={{ marginLeft: "auto" }}>{tx(prognose && t !== start ? "karte.legendePrognose" : "karte.legende")}</span>
        </div>
        )}
        {zeigeLegende && zeigeRegen && regenDaten && (
          <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 9, color: "#33506f", flexWrap: "wrap", marginTop: 2 }}>
            <span>{tx("karte.regenLegende")}</span>
            <span>0</span>
            <span style={{ width: 90, height: 8, borderRadius: 4, border: "1px solid #c6d6e6", background: verlaufCss(REGEN_LEGENDE.map(regenFarbe)) }} />
            <span>{REGEN_LEGENDE[REGEN_LEGENDE.length - 1]}+</span>
          </div>
        )}
      </div>
      </div>
      )}
      </div>

      {!versteckt && (fehler.length > 0 || karteFehler) && (
        <div role="status" style={{ position: "absolute", top: "42%", left: "calc(10px + var(--s-l))", right: "calc(10px + var(--s-r))", background: "rgba(255,244,230,0.97)", color: "#8a4b00", border: "1px solid #f1d0a0", borderRadius: 10, padding: "8px 12px", fontSize: 12 }}>
          {karteFehler ? tx(karteFehler) : tx("karte.nichtErreichbar", { liste: fehler.map((k) => tx(k)).join(", ") })}
        </div>
      )}
    </div>
  );
}
