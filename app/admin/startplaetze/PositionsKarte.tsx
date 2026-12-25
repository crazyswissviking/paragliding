"use client";
// Kleine Karte zum Setzen einer Position: tippen oder Punkt verschieben.
import { useEffect, useRef } from "react";
import { Map as MapLibreMap, Marker, NavigationControl } from "maplibre-gl";
import type { StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

const STIL_URL = process.env.NEXT_PUBLIC_ISLAND_KARTENSTIL ?? "https://tiles.openfreemap.org/styles/liberty";
const STIL: string | StyleSpecification = STIL_URL === "leer" ? { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#dbe8ee" } }] } : STIL_URL;

export default function PositionsKarte({ lat, lng, onWahl }: { lat: number | null; lng: number | null; onWahl: (lat: number, lng: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const karte = useRef<MapLibreMap | null>(null);
  const punkt = useRef<Marker | null>(null);
  const wahl = useRef(onWahl);
  useEffect(() => { wahl.current = onWahl; }, [onWahl]);

  useEffect(() => {
    if (!box.current) return;
    let m: MapLibreMap;
    try {
      m = new MapLibreMap({ container: box.current, style: STIL, center: [-19, 64.95], zoom: 5, maxZoom: 17 });
    } catch {
      return; // ohne WebGL: Koordinaten von Hand eingeben
    }
    m.addControl(new NavigationControl({ showCompass: false }), "top-right");
    m.on("click", (e) => wahl.current(e.lngLat.lat, e.lngLat.lng));
    karte.current = m;
    return () => { m.remove(); karte.current = null; punkt.current = null; };
  }, []);

  useEffect(() => {
    const m = karte.current;
    if (!m) return;
    if (lat == null || lng == null) { punkt.current?.remove(); punkt.current = null; return; }
    if (!punkt.current) {
      const p = new Marker({ color: "#1a9641", draggable: true }).setLngLat([lng, lat]).addTo(m);
      p.on("dragend", () => { const l = p.getLngLat(); wahl.current(l.lat, l.lng); });
      punkt.current = p;
      m.jumpTo({ center: [lng, lat], zoom: 12 });
    } else {
      punkt.current.setLngLat([lng, lat]);
      if (!m.getBounds().contains([lng, lat])) m.jumpTo({ center: [lng, lat] });
    }
  }, [lat, lng]);

  return <div ref={box} style={{ height: 300, borderRadius: 8, overflow: "hidden", background: "#dbe8ee" }} />;
}
