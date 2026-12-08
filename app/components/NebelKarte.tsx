"use client";
// Nebelkarte: Ampelzonen je Region, dazu Webcams und Messstationen als farbige Punkte (Farbe = Urteil, Zahl = Höhe in m).
// Kartenbibliothek: MapLibre GL JS. Basiskarte: swisstopo (Pixelkarte farbig/grau).
import { useEffect, useRef, useState } from "react";
import { GeoJSONSource, Map as MapLibreMap, NavigationControl, Popup } from "maplibre-gl";
import type { MapLayerMouseEvent, StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { AMPEL_FARBE, AMPEL_PUNKT, AMPEL_WORT, LEERE_ZONEN, PROGNOSE_WORT, URTEIL_FARBE, URTEIL_WORT, punkteFeatures, zonenFeatures, type KartenZeit } from "../lib/nebel/darstellung";
import type { NebelAntwort, Urteil } from "../lib/nebel/typen";

const TEXT = "#1f3a5a";
const TEXT2 = "#5b7491";
const RAND = "#cfe0f2";
const BLAU = "#3a6ea5";

const swisstopo = (id: string, layer: string, typ: "jpeg" | "png"): [string, { type: "raster"; tiles: string[]; tileSize: number; maxzoom: number; attribution: string }] => [
  id,
  {
    type: "raster",
    tiles: [`https://wmts.geo.admin.ch/1.0.0/${layer}/default/current/3857/{z}/{x}/{y}.${typ}`],
    tileSize: 256,
    maxzoom: 18,
    attribution: '© <a href="https://www.swisstopo.admin.ch" target="_blank" rel="noopener noreferrer">swisstopo</a>',
  },
];
const STIL: StyleSpecification = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: Object.fromEntries([swisstopo("farbe", "ch.swisstopo.pixelkarte-farbe", "jpeg"), swisstopo("grau", "ch.swisstopo.pixelkarte-grau", "jpeg")]),
  layers: [
    { id: "basis-farbe", type: "raster", source: "farbe" },
    { id: "basis-grau", type: "raster", source: "grau", layout: { visibility: "none" } },
  ],
};

// Ausschnitt: alle fünf Regionen
const GRENZEN: [[number, number], [number, number]] = [[7.25, 46.5], [8.15, 46.82]];
const URTEILE: Urteil[] = ["nebel", "ueber", "decke", "dunst", "frei", "keine"];

type Props = { nebel: NebelAntwort; fokus?: string };

export default function NebelKarte({ nebel, fokus }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const karte = useRef<MapLibreMap | null>(null);
  const [bereit, setBereit] = useState(false);
  const [zeit, setZeit] = useState<KartenZeit>("jetzt");
  const [zeigeZonen, setZeigeZonen] = useState(true);
  const [zeigePunkte, setZeigePunkte] = useState(true);
  const [grau, setGrau] = useState(false);
  const [karteFehler, setKarteFehler] = useState("");
  const daten = useRef({ zonen: LEERE_ZONEN, punkte: LEERE_ZONEN });

  // Karte anlegen
  useEffect(() => {
    if (!box.current) return;
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const map = new MapLibreMap({
      container: box.current,
      style: STIL,
      bounds: GRENZEN,
      fitBoundsOptions: { padding: 10, animate: false },
      minZoom: 7,
      maxZoom: 15,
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
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    karte.current = map;
    map.on("error", (e) => {
      const m = (e as { error?: { message?: string } }).error?.message ?? "";
      if (/tile|fetch|network|load/i.test(m)) setKarteFehler("Kartenkacheln laden nicht vollständig (swisstopo).");
    });
    map.on("load", () => {
      map.addSource("nebelzonen", { type: "geojson", data: daten.current.zonen });
      map.addSource("nebelpunkte", { type: "geojson", data: daten.current.punkte });
      map.addLayer({ id: "zonen-flaeche", type: "fill", source: "nebelzonen", paint: { "fill-color": ["get", "farbe"], "fill-opacity": 0.22 } });
      map.addLayer({ id: "zonen-rand", type: "line", source: "nebelzonen", paint: { "line-color": ["get", "farbe"], "line-width": 2.5, "line-opacity": 0.9 } });
      map.addLayer({
        id: "zonen-text", type: "symbol", source: "nebelzonen",
        layout: { "text-field": ["get", "beschriftung"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-allow-overlap": false },
        paint: { "text-color": TEXT, "text-halo-color": "#fff", "text-halo-width": 1.8 },
      });
      map.addLayer({
        id: "punkte-kreis", type: "circle", source: "nebelpunkte",
        paint: {
          "circle-radius": ["case", ["==", ["get", "typ"], "kamera"], 8, 5.5],
          "circle-color": ["get", "farbe"],
          "circle-stroke-color": ["case", ["==", ["get", "typ"], "kamera"], "#ffffff", "#1f3a5a"],
          "circle-stroke-width": ["case", ["==", ["get", "typ"], "kamera"], 2.5, 1.5],
        },
      });
      map.addLayer({
        id: "punkte-text", type: "symbol", source: "nebelpunkte", minzoom: 9,
        layout: { "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"], "text-size": 10, "text-offset": [0, 1.35], "text-allow-overlap": false },
        paint: { "text-color": TEXT, "text-halo-color": "#fff", "text-halo-width": 1.5 },
      });
      map.on("click", "punkte-kreis", (e: MapLayerMouseEvent) => {
        const f = e.features?.[0];
        if (f) new Popup({ offset: 10, maxWidth: "260px" }).setLngLat(e.lngLat).setHTML(String(f.properties?.popup ?? "")).addTo(map);
      });
      map.on("mouseenter", "punkte-kreis", () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", "punkte-kreis", () => (map.getCanvas().style.cursor = ""));
      setBereit(true);
    });
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(box.current);
    return () => {
      ro.disconnect();
      map.remove();
      karte.current = null;
    };
  }, []);

  // Daten in die Ebenen schreiben
  useEffect(() => {
    const map = karte.current;
    daten.current = {
      zonen: zeigeZonen ? zonenFeatures(nebel.regionen, zeit) : LEERE_ZONEN,
      punkte: zeigePunkte ? punkteFeatures(nebel.regionen) : LEERE_ZONEN,
    };
    if (!bereit || !map) return;
    (map.getSource("nebelzonen") as GeoJSONSource | undefined)?.setData(daten.current.zonen);
    (map.getSource("nebelpunkte") as GeoJSONSource | undefined)?.setData(daten.current.punkte);
  }, [nebel, zeit, zeigeZonen, zeigePunkte, bereit]);

  // Basiskarte umschalten
  useEffect(() => {
    const map = karte.current;
    if (!bereit || !map) return;
    map.setLayoutProperty("basis-farbe", "visibility", grau ? "none" : "visible");
    map.setLayoutProperty("basis-grau", "visibility", grau ? "visible" : "none");
  }, [grau, bereit]);

  // Auf die gewählte Region zoomen
  useEffect(() => {
    const map = karte.current;
    if (!bereit || !map || !fokus) return;
    const r = nebel.regionen.find((x) => x.id === fokus);
    if (r) map.flyTo({ center: [r.lng, r.lat], zoom: 10.3, duration: 700 });
  }, [fokus, bereit, nebel]);

  const knopf = (aktiv: boolean): React.CSSProperties => ({
    border: `1px solid ${aktiv ? BLAU : RAND}`,
    background: aktiv ? "#e8f1fb" : "#fff",
    color: aktiv ? BLAU : TEXT2,
    borderRadius: 999,
    padding: "4px 11px",
    fontSize: 12,
    fontWeight: 700,
    cursor: "pointer",
  });

  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
        <button onClick={() => setZeigeZonen((v) => !v)} style={knopf(zeigeZonen)} aria-pressed={zeigeZonen}>Ampelzonen</button>
        {zeigeZonen && (
          <>
            <button onClick={() => setZeit("jetzt")} style={knopf(zeit === "jetzt")} aria-pressed={zeit === "jetzt"}>Jetzt</button>
            <button onClick={() => setZeit("morgen")} style={knopf(zeit === "morgen")} aria-pressed={zeit === "morgen"} title="Schlimmster Wert von Nacht und Morgen">Nacht/Morgen</button>
          </>
        )}
        <button onClick={() => setZeigePunkte((v) => !v)} style={knopf(zeigePunkte)} aria-pressed={zeigePunkte}>Webcams & Stationen</button>
        <button onClick={() => setGrau((v) => !v)} style={knopf(grau)} aria-pressed={grau} title="Graue Basiskarte für bessere Lesbarkeit der Farben">Grau</button>
      </div>
      <div ref={box} role="application" aria-label="Nebelkarte" style={{ width: "100%", height: 440, borderRadius: 12, overflow: "hidden", border: `1px solid ${RAND}`, background: "#e9eef4" }} />
      {karteFehler && <div style={{ fontSize: 11, color: "#e07b00", marginTop: 4 }}>{karteFehler}</div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", marginTop: 8, fontSize: 11, color: TEXT2 }}>
        {zeigePunkte &&
          URTEILE.map((u) => (
            <span key={u} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: URTEIL_FARBE[u], border: "1.5px solid #fff", boxShadow: "0 0 0 1px #9fb3c8" }} />
              {URTEIL_WORT[u]}
            </span>
          ))}
        {zeigeZonen &&
          nebel.regionen.map((r) => {
            const a = zeit === "jetzt" ? r.ampelJetzt : r.ampelMorgen;
            return (
              <span key={r.id} style={{ color: AMPEL_FARBE[a], fontWeight: 700 }}>
                {AMPEL_PUNKT[a]} {r.name}: {(zeit === "jetzt" ? AMPEL_WORT : PROGNOSE_WORT)[a]}
              </span>
            );
          })}
      </div>
      <div style={{ fontSize: 10, color: "#8aa0b8", marginTop: 4, lineHeight: 1.5 }}>
        Grosse Punkte = Webcams, kleine mit dunklem Rand = Messstationen; die Zahl ist die Höhe in m ü. M. Zonen sind Kreise um die Regionen, keine genaue Nebelfläche. Die Lage der Webcams ist auf ca. 1 km genau.
      </div>
    </div>
  );
}
