"use client";
// Zusätzliche Ebenen der Island-Karte: Tag/Nacht mit Nordlicht und der Strassenzustand in Farbe. Daten werden erst beim Einschalten geholt.
import { useEffect, useRef, useState } from "react";
import { Popup, type CanvasSource, type GeoJSONSource, type Map as MapLibreMap, type MapGeoJSONFeature, type MapMouseEvent } from "maplibre-gl";
import { kpBei, nachtFarbe, nordlichtStufe, nordlichtStufen, wolkenBei, type Farbe, type Kp, type Wolken } from "../../lib/island/nordlicht";
import type { Strasse } from "../../lib/island/strassen";
import { indexBei, sonnenHoehe } from "../../lib/island/zeit";
import type { TextSchluessel } from "../../lib/i18n/uebersetzen";

function useNachladen<T>(url: string, an: boolean, minuten: number) {
  const [daten, setDaten] = useState<T | null>(null);
  const [fehlt, setFehlt] = useState(false);
  useEffect(() => {
    if (!an) return;
    let weg = false;
    const laden = () => fetch(url)
      .then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json() as Promise<T>; })
      .then((d) => { if (!weg) { setDaten(d); setFehlt(false); } })
      .catch(() => { if (!weg) setFehlt(true); });
    laden();
    const id = setInterval(() => { if (!document.hidden) laden(); }, minuten * 60_000);
    return () => { weg = true; clearInterval(id); };
  }, [url, an, minuten]);
  return { daten, fehlt };
}

// Gebiet des Schattenbildes: weit um Island
const G = { west: -50, ost: 12, sued: 55, nord: 73 };
const B = 190, H = 140;
const merkY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

// Quadrate mit klaren Kanten: rund 2 km Seitenlänge (Längengrade bei 65° Nord), auf der Karte quadratisch.
// Ohne Fugen, weil diese in der Gesamtansicht flimmern würden. PIXEL = Auflösung je Quadrat im Canvas.
const KANTE = 2 / (111.32 * Math.cos((65 * Math.PI) / 180)), PIXEL = 3;
type Gebiet = { lat0: number; lng0: number; dlat: number; dlng: number; ny: number; nx: number };

function zeichneQuadrate(m: MapLibreMap, id: string, bild: HTMLCanvasElement, g: Gebiet, farbe: (lat: number, lng: number) => Farbe | null) {
  const ost = g.lng0 + (g.nx - 1) * g.dlng, nord = g.lat0 + (g.ny - 1) * g.dlat;
  const schritt = (KANTE * Math.PI) / 180, oben = merkY(nord);
  const nx = Math.floor((ost - g.lng0) / KANTE), ny = Math.floor((oben - merkY(g.lat0)) / schritt);
  const breite = (y: number) => (Math.atan(Math.sinh(y)) * 180) / Math.PI;
  bild.width = nx * PIXEL; bild.height = ny * PIXEL;
  const ctx = bild.getContext("2d");
  if (!ctx) return;
  for (let y = 0; y < ny; y++) {
    const lat = breite(oben - (y + 0.5) * schritt);
    for (let x = 0; x < nx; x++) {
      const c = farbe(lat, g.lng0 + (x + 0.5) * KANTE);
      if (!c || !c[3]) continue;
      ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${c[3]})`;
      ctx.fillRect(x * PIXEL, y * PIXEL, PIXEL, PIXEL);
    }
  }
  const sued = breite(oben - ny * schritt), rechts = g.lng0 + nx * KANTE;
  if (!m.getLayer(id)) {
    m.addSource(id, { type: "canvas", canvas: bild, coordinates: [[g.lng0, nord], [rechts, nord], [rechts, sued], [g.lng0, sued]], animate: false });
    m.addLayer({ id, type: "raster", source: id, paint: { "raster-fade-duration": 0, "raster-resampling": "nearest" } }, "regionen-flaeche");
  }
  const quelle = m.getSource(id) as CanvasSource | undefined;
  quelle?.play(); // neues Bild hochladen
  quelle?.pause();
  m.setLayoutProperty(id, "visibility", "visible");
}

export type NachtStand = { kp: number | null; dunkel: boolean; fehlt: boolean };

export function useNachtEbene(karte: { current: MapLibreMap | null }, bereit: boolean, schatten: boolean, nordlicht: boolean, ms: number): NachtStand {
  const { daten, fehlt } = useNachladen<{ kp: Kp[] | null; wolken: Wolken | null }>("/api/island/nordlicht", nordlicht, 30);
  const cv = useRef<HTMLCanvasElement | null>(null);
  const cvAurora = useRef<HTMLCanvasElement | null>(null);
  const zeit = Math.round(ms / 300_000) * 300_000; // neu zeichnen nur alle 5 Minuten Kartenzeit
  const kp = daten?.kp ? kpBei(daten.kp, zeit) : null;

  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    if (!schatten) { if (m.getLayer("nacht")) m.setLayoutProperty("nacht", "visibility", "none"); return; }
    const bild = (cv.current ??= document.createElement("canvas"));
    bild.width = B; bild.height = H;
    const ctx = bild.getContext("2d");
    if (!ctx) return;
    const pixel = ctx.createImageData(B, H);
    const oben = merkY(G.nord), unten = merkY(G.sued);
    for (let y = 0; y < H; y++) {
      const lat = (Math.atan(Math.sinh(oben + ((unten - oben) * (y + 0.5)) / H)) * 180) / Math.PI;
      for (let x = 0; x < B; x++) {
        const c = nachtFarbe(sonnenHoehe(zeit, lat, G.west + ((G.ost - G.west) * x) / (B - 1)));
        const k = (y * B + x) * 4;
        pixel.data[k] = c[0]; pixel.data[k + 1] = c[1]; pixel.data[k + 2] = c[2]; pixel.data[k + 3] = Math.round(c[3] * 255);
      }
    }
    ctx.putImageData(pixel, 0, 0);
    if (!m.getLayer("nacht")) {
      m.addSource("nacht", { type: "canvas", canvas: bild, coordinates: [[G.west, G.nord], [G.ost, G.nord], [G.ost, G.sued], [G.west, G.sued]], animate: false });
      m.addLayer({ id: "nacht", type: "raster", source: "nacht", paint: { "raster-fade-duration": 0 } }, m.getLayer("aurora") ? "aurora" : "regionen-flaeche");
    }
    const quelle = m.getSource("nacht") as CanvasSource | undefined;
    quelle?.play(); // neues Bild hochladen
    quelle?.pause();
    m.setLayoutProperty("nacht", "visibility", "visible");
  }, [karte, bereit, schatten, zeit]);

  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    const w = daten?.wolken;
    const i = w ? Math.round(indexBei(w.zeiten, new Date(zeit).toISOString().slice(0, 16))) : -1;
    if (!nordlicht || !w || i < 0) { if (m.getLayer("aurora")) m.setLayoutProperty("aurora", "visibility", "none"); return; }
    const farben = nordlichtStufen(kp);
    zeichneQuadrate(m, "aurora", (cvAurora.current ??= document.createElement("canvas")), w, (lat, lng) => {
      const wolken = wolkenBei(w, i, lat, lng);
      const stufe = wolken == null ? null : nordlichtStufe(sonnenHoehe(zeit, lat, lng), wolken, kp ?? 2);
      return stufe == null ? null : farben[stufe];
    });
  }, [karte, bereit, nordlicht, zeit, daten, kp]);

  return { kp, dunkel: sonnenHoehe(zeit, 64.9, -19) < -6, fehlt: fehlt || (!!daten && (!daten.kp || !daten.wolken)) };
}

// Farben und Ränder der Legende auf umferdin.is, Reihenfolge wie Stufe
export const STRASSEN_FARBEN = ["#777777", "#00d23c", "#0096ff", "#0026d5", "#c33cff", "#d1dfee", "#ffffff", "#fedd00", "#ffa800", "#ff0000"];
export const STRASSEN_RAENDER = ["#3e3e3e", "#018613", "#0624d7", "#031066", "#500db5", "#031066", "#0092ff", "#b59200", "#bf5c00", "#8c1400"];
const nachStufe = (farben: string[]) => ["match", ["get", "stufe"], ...farben.slice(1).flatMap((farbe, i) => [i + 1, farbe]), farben[0]] as unknown as string;

export function useStrassenEbene(karte: { current: MapLibreMap | null }, bereit: boolean, an: boolean, tx: (k: TextSchluessel) => string) {
  const { daten, fehlt } = useNachladen<{ strassen: Strasse[] }>("/api/island/strassen", an, 10);
  const txRef = useRef(tx);
  useEffect(() => { txRef.current = tx; }, [tx]);

  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    const sichtbar = () => {
      for (const id of ["strassen-rand", "strassen"]) if (m.getLayer(id)) m.setLayoutProperty(id, "visibility", an ? "visible" : "none");
    };
    if (!daten) { sichtbar(); return; }
    const features = daten.strassen.map((s) => ({ type: "Feature" as const, properties: { name: s.name, code: s.code, stufe: s.stufe }, geometry: { type: "LineString" as const, coordinates: s.linie } }));
    const sammlung = { type: "FeatureCollection" as const, features };
    const quelle = m.getSource("strassen") as GeoJSONSource | undefined;
    if (quelle) { quelle.setData(sammlung); sichtbar(); return; }
    m.addSource("strassen", { type: "geojson", data: sammlung, attribution: "Vegagerðin (CC BY 4.0)" });
    const vor = m.getLayer("startplaetze") ? "startplaetze" : undefined;
    const breite = ["interpolate", ["linear"], ["zoom"], 5, 1.8, 9, 4, 12, 7] as const;
    m.addLayer({ id: "strassen-rand", type: "line", source: "strassen", layout: { "line-cap": "round", "line-join": "round", "line-sort-key": ["get", "stufe"] }, paint: { "line-color": nachStufe(STRASSEN_RAENDER), "line-width": ["interpolate", ["linear"], ["zoom"], 5, 3.4, 9, 6.5, 12, 10] } }, vor);
    m.addLayer({
      id: "strassen", type: "line", source: "strassen", layout: { "line-cap": "round", "line-join": "round", "line-sort-key": ["get", "stufe"] },
      paint: { "line-color": nachStufe(STRASSEN_FARBEN), "line-width": [...breite] as unknown as number },
    }, vor);
    sichtbar();
  }, [karte, bereit, an, daten]);

  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    let popup: Popup | null = null;
    const klick = (e: MapMouseEvent) => {
      if (!m.getLayer("strassen") || m.queryRenderedFeatures(e.point, { layers: ["stationen", "webcams", "erdbeben", "startplaetze"] }).length) return;
      const f: MapGeoJSONFeature | undefined = m.queryRenderedFeatures([[e.point.x - 5, e.point.y - 5], [e.point.x + 5, e.point.y + 5]], { layers: ["strassen"] })[0];
      if (!f) return;
      const div = document.createElement("div");
      const titel = document.createElement("strong");
      titel.textContent = String(f.properties.name);
      const zustand = document.createElement("div");
      zustand.textContent = txRef.current(`strasse.${f.properties.code}` as TextSchluessel);
      div.append(titel, zustand);
      popup?.remove();
      popup = new Popup({ closeButton: true, maxWidth: "260px" }).setLngLat(e.lngLat).setDOMContent(div).addTo(m);
    };
    m.on("click", klick);
    return () => { m.off("click", klick); popup?.remove(); };
  }, [karte, bereit]);

  return { fehlt, laedt: an && !daten && !fehlt };
}

// --- Bewölkung (vedur.is) ---
/** Stufen der Wolken-Quadrate ab der jeweiligen Bewölkung in %; darunter klar */
export const WOLKEN_STUFEN: { ab: number; farbe: Farbe }[] = [
  { ab: 15, farbe: [205, 212, 230, 0.66] },
  { ab: 40, farbe: [128, 142, 180, 0.8] },
  { ab: 65, farbe: [62, 74, 118, 0.88] },
  { ab: 85, farbe: [16, 20, 44, 0.95] },
];

export function useWolkenEbene(karte: { current: MapLibreMap | null }, bereit: boolean, an: boolean, ms: number): { fehlt: boolean; laedt: boolean; ohneZeit: boolean } {
  const { daten, fehlt } = useNachladen<Wolken>("/api/island/wolken", an, 30);
  const cv = useRef<HTMLCanvasElement | null>(null);
  const zeit = Math.round(ms / 3600_000) * 3600_000;
  const i = daten ? daten.zeiten.indexOf(new Date(zeit).toISOString().slice(0, 16)) : -1;
  const ohneZeit = !!daten && (i < 0 || daten.werte[i].every((n) => n < 0));

  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    if (!an || !daten || ohneZeit) { if (m.getLayer("wolken")) m.setLayoutProperty("wolken", "visibility", "none"); return; }
    zeichneQuadrate(m, "wolken", (cv.current ??= document.createElement("canvas")), daten, (lat, lng) => {
      const n = wolkenBei(daten, i, lat, lng) ?? -1;
      return WOLKEN_STUFEN.findLast((st) => n >= st.ab)?.farbe ?? null;
    });
  }, [karte, bereit, an, daten, i, ohneZeit]);

  return { fehlt, laedt: !daten && !fehlt, ohneZeit };
}
