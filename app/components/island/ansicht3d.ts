"use client";
// 3D-Ansicht der Island-Karte: Gelände aus Höhendaten, Schattierung und Berggipfel mit Höhenangabe.
import { useEffect, useRef, useState } from "react";
import { NavigationControl, type Map as MapLibreMap, type RasterDEMSourceSpecification } from "maplibre-gl";

const HOEHEN: RasterDEMSourceSpecification = {
  type: "raster-dem", encoding: "terrarium", tileSize: 256, maxzoom: 12,
  tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
  attribution: '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener noreferrer">Terrain Tiles (Mapzen, ArcticDEM, USGS)</a>',
};
const NEIGUNG = 60;
const ZOOM_START = 8;
const ZOOM_2D = 12, ZOOM_3D = 14; // grösster Zoom je Ansicht

/** Von weit weg wären selbst 2000 m kaum zu sehen, darum überhöht; nah dran fast massstäblich. */
export const ueberhoehung = (zoom: number) => (zoom < 6 ? 5 : zoom < 7.5 ? 3.5 : zoom < 9 ? 2.5 : zoom < 10.5 ? 1.8 : 1.3);

function ebenenAnlegen(m: MapLibreMap) {
  if (m.getSource("gelaende")) return;
  // Zwei Quellen, wie von MapLibre empfohlen: eine für die Form, eine für die Schattierung
  m.addSource("gelaende", HOEHEN);
  m.addSource("gelaende-schatten", HOEHEN);
  const stil = m.getStyle();
  const ersteSchrift = stil.layers.find((l) => l.type === "symbol")?.id;
  m.addLayer({
    id: "gelaende-schatten", type: "hillshade", source: "gelaende-schatten",
    paint: { "hillshade-exaggeration": 0.45, "hillshade-shadow-color": "#3b4a63", "hillshade-highlight-color": "#ffffff", "hillshade-accent-color": "#5b6b84" },
  }, ersteSchrift);
  const vektor = Object.entries(stil.sources).find(([, q]) => q.type === "vector")?.[0];
  if (!vektor) return;
  m.addLayer({
    id: "gipfel", type: "symbol", source: vektor, "source-layer": "mountain_peak", minzoom: 7,
    filter: ["all", ["has", "ele"], ["match", ["get", "class"], ["peak", "volcano"], true, false]],
    layout: {
      "text-field": ["concat", "▲\n", ["coalesce", ["get", "name"], ""], "\n", ["to-string", ["round", ["to-number", ["get", "ele"], 0]]], " m"],
      "text-font": ["Noto Sans Bold"], "text-size": 11, "text-anchor": "bottom", "text-max-width": 9, "text-padding": 6,
      "symbol-sort-key": ["-", 0, ["to-number", ["get", "ele"], 0]], // höchste zuerst
    },
    paint: { "text-color": "#5a3414", "text-halo-color": "rgba(255,255,255,0.92)", "text-halo-width": 1.6 },
  }, m.getLayer("startplaetze") ? "startplaetze" : undefined);
}

/** Schaltet die 3D-Ansicht. Rückgabe: aktuelle Überhöhung der Berge */
export function useAnsicht3d(karte: { current: MapLibreMap | null }, bereit: boolean, an: boolean, standort: () => [number, number] | null): number {
  const standortRef = useRef(standort);
  useEffect(() => { standortRef.current = standort; });
  const [faktor, setFaktor] = useState(1);
  useEffect(() => {
    const m = karte.current;
    if (!m || !bereit || !an) return;
    ebenenAnlegen(m);
    const sichtbar = (ja: boolean) => { for (const id of ["gelaende-schatten", "gipfel"]) if (m.getLayer(id)) m.setLayoutProperty(id, "visibility", ja ? "visible" : "none"); };
    sichtbar(true);
    let jetzt = 0;
    const anpassen = () => {
      const f = ueberhoehung(m.getZoom());
      if (f === jetzt) return;
      jetzt = f;
      m.setTerrain({ source: "gelaende", exaggeration: f });
      setFaktor(f);
    };
    anpassen();
    m.on("zoomend", anpassen);
    m.setMaxZoom(ZOOM_3D);
    const kompass = new NavigationControl({ showZoom: false, showCompass: true, visualizePitch: true });
    m.addControl(kompass, "top-right");
    // Aus der Gesamtansicht näher heran (zum eigenen Standort, falls bekannt), sonst sind die Berge zu klein
    const weitWeg = m.getZoom() < ZOOM_START;
    m.easeTo({ pitch: NEIGUNG, duration: 1200, ...(weitWeg ? { zoom: ZOOM_START, center: standortRef.current() ?? m.getCenter() } : {}) });
    return () => {
      m.off("zoomend", anpassen);
      // Beim Verlassen der Seite ist die Karte schon entfernt
      // eslint-disable-next-line react-hooks/exhaustive-deps
      if (karte.current !== m) return;
      m.stop();
      m.removeControl(kompass);
      m.setTerrain(null);
      sichtbar(false);
      m.setMaxZoom(ZOOM_2D);
      m.easeTo({ pitch: 0, bearing: 0, duration: 600 });
    };
  }, [karte, bereit, an]);
  return faktor;
}
