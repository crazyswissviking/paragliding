"use client";
// Zusätzliche Ebenen der Island-Karte: Tag/Nacht mit Nordlicht und der Strassenzustand in Farbe. Daten werden erst beim Einschalten geholt.
import { useEffect, useRef, useState } from "react";
import { Popup, type CanvasSource, type GeoJSONSource, type Map as MapLibreMap, type MapGeoJSONFeature, type MapMouseEvent } from "maplibre-gl";
import { kpBei, nachtFarbe, wolkenBei, type Kp, type Wolken } from "../../lib/island/nordlicht";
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

export type NachtStand = { kp: number | null; dunkel: boolean; fehlt: boolean };

export function useNachtEbene(karte: { current: MapLibreMap | null }, bereit: boolean, schatten: boolean, nordlicht: boolean, ms: number): NachtStand {
  const { daten, fehlt } = useNachladen<{ kp: Kp[] | null; wolken: Wolken | null }>("/api/island/nordlicht", nordlicht, 30);
  const cv = useRef<HTMLCanvasElement | null>(null);
  const zeit = Math.round(ms / 300_000) * 300_000; // neu zeichnen nur alle 5 Minuten Kartenzeit
  const kp = daten?.kp ? kpBei(daten.kp, zeit) : null;

  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit) return;
    const an = schatten || nordlicht;
    if (!an && !m.getLayer("nacht")) return;
    const bild = (cv.current ??= document.createElement("canvas"));
    bild.width = B; bild.height = H;
    const ctx = bild.getContext("2d");
    if (!ctx) return;
    const w = nordlicht ? daten?.wolken : null;
    const iso = new Date(zeit).toISOString().slice(0, 16);
    const i = w ? Math.round(indexBei(w.zeiten, iso)) : -1;
    const pixel = ctx.createImageData(B, H);
    const oben = merkY(G.nord), unten = merkY(G.sued);
    for (let y = 0; y < H; y++) {
      const lat = (Math.atan(Math.sinh(oben + ((unten - oben) * (y + 0.5)) / H)) * 180) / Math.PI;
      for (let x = 0; x < B; x++) {
        const lng = G.west + ((G.ost - G.west) * x) / (B - 1);
        const wolken = w && i >= 0 ? wolkenBei(w, i, lat, lng) : null;
        const rand = w ? Math.min((lng - w.lng0) / 1.5, (w.lng0 + (w.nx - 1) * w.dlng - lng) / 1.5, (lat - w.lat0) / 0.8, (w.lat0 + (w.ny - 1) * w.dlat - lat) / 0.8) : 0;
        const c = nachtFarbe(sonnenHoehe(zeit, lat, lng), schatten, wolken == null ? null : { wolken, kp: kp ?? 2, rand });
        const k = (y * B + x) * 4;
        pixel.data[k] = c[0]; pixel.data[k + 1] = c[1]; pixel.data[k + 2] = c[2]; pixel.data[k + 3] = Math.round(c[3] * 255);
      }
    }
    ctx.putImageData(pixel, 0, 0);
    if (!m.getLayer("nacht")) {
      m.addSource("nacht", { type: "canvas", canvas: bild, coordinates: [[G.west, G.nord], [G.ost, G.nord], [G.ost, G.sued], [G.west, G.sued]], animate: false });
      m.addLayer({ id: "nacht", type: "raster", source: "nacht", paint: { "raster-fade-duration": 0 } }, "regionen-flaeche");
    }
    const quelle = m.getSource("nacht") as CanvasSource | undefined;
    quelle?.play(); // neues Bild hochladen
    quelle?.pause();
    m.setLayoutProperty("nacht", "visibility", an ? "visible" : "none");
  }, [karte, bereit, schatten, nordlicht, zeit, daten, kp]);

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
/** Farbe und Deckkraft zur Bewölkung 0…1: unter 15 % klar, dann von hellem Grau-Blau zu dunklem Schiefer */
export function wolkenFarbe(n: number): [number, number, number, number] {
  if (n < 0.15) return [255, 255, 255, 0];
  const t = Math.min(1, (n - 0.15) / 0.85);
  const m = (a: number, b: number) => Math.round(a + (b - a) * t);
  return [m(196, 42), m(204, 50), m(224, 84), Math.round((0.45 + 0.45 * t) * 100) / 100];
}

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
    const ost = daten.lng0 + (daten.nx - 1) * daten.dlng, nord = daten.lat0 + (daten.ny - 1) * daten.dlat;
    const bild = (cv.current ??= document.createElement("canvas"));
    bild.width = B; bild.height = H;
    const ctx = bild.getContext("2d");
    if (!ctx) return;
    const pixel = ctx.createImageData(B, H);
    const oben = merkY(nord), unten = merkY(daten.lat0);
    for (let y = 0; y < H; y++) {
      const lat = (Math.atan(Math.sinh(oben + ((unten - oben) * (y + 0.5)) / H)) * 180) / Math.PI;
      for (let x = 0; x < B; x++) {
        const lng = daten.lng0 + ((ost - daten.lng0) * x) / (B - 1);
        const n = Math.max(0, wolkenBei(daten, i, lat, lng) ?? 0) / 100;
        const rand = Math.max(0, Math.min(1, (lng - daten.lng0) / 1.5, (ost - lng) / 1.5, (lat - daten.lat0) / 0.6, (nord - lat) / 0.6));
        const k = (y * B + x) * 4;
        const [r, g, b, a] = wolkenFarbe(n);
        pixel.data[k] = r; pixel.data[k + 1] = g; pixel.data[k + 2] = b; pixel.data[k + 3] = Math.round(a * rand * 255);
      }
    }
    ctx.putImageData(pixel, 0, 0);
    const ecken: [[number, number], [number, number], [number, number], [number, number]] = [[daten.lng0, nord], [ost, nord], [ost, daten.lat0], [daten.lng0, daten.lat0]];
    if (!m.getLayer("wolken")) {
      m.addSource("wolken", { type: "canvas", canvas: bild, coordinates: ecken, animate: false });
      m.addLayer({ id: "wolken", type: "raster", source: "wolken", paint: { "raster-fade-duration": 0 } }, "regionen-flaeche");
    }
    const quelle = m.getSource("wolken") as CanvasSource | undefined;
    quelle?.play();
    quelle?.pause();
    m.setLayoutProperty("wolken", "visibility", "visible");
  }, [karte, bereit, an, daten, i, ohneZeit]);

  return { fehlt, laedt: !daten && !fehlt, ohneZeit };
}
