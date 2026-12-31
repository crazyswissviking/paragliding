"use client";
// Bedienfelder der Island-Karte frei verschieben: am Griff ✥ ziehen, Doppeltipp auf den Griff setzt zurück.
// Die Lage bleibt je Gerät im Browser gespeichert.
import { useEffect, useRef } from "react";

const ZURUECK = "ik-anordnung-zurueck";
export const anordnungZuruecksetzen = () => window.dispatchEvent(new Event(ZURUECK));

/** Macht «ziel» am «griff» verschiebbar. Der Griff bleibt immer innerhalb von «rahmen», damit nichts verloren geht. */
export function verschiebbar(griff: HTMLElement, ziel: HTMLElement, rahmen: HTMLElement, name: string): () => void {
  const schluessel = `ik-lage-${name}`;
  let gemerkt = { x: 0, y: 0 };
  try {
    const roh = JSON.parse(localStorage.getItem(schluessel) ?? "") as { x?: unknown; y?: unknown };
    if (typeof roh.x === "number" && typeof roh.y === "number") gemerkt = { x: roh.x, y: roh.y };
  } catch { /* noch nichts verschoben */ }
  const speichern = () => { try { localStorage.setItem(schluessel, JSON.stringify(gemerkt)); } catch { /* ohne Speicher gilt die Lage bis zum Neuladen */ } };
  let lage = { ...gemerkt };
  const setzen = () => { ziel.style.translate = lage.x || lage.y ? `${lage.x}px ${lage.y}px` : ""; };
  const begrenzen = () => {
    const g = griff.getBoundingClientRect(), r = rahmen.getBoundingClientRect();
    if (!g.width) return;
    lage.x += Math.max(0, r.left - g.left) - Math.max(0, g.right - r.right);
    lage.y += Math.max(0, r.top - g.top) - Math.max(0, g.bottom - r.bottom);
    setzen();
  };
  const anwenden = () => { lage = { ...gemerkt }; setzen(); begrenzen(); };

  let zug: { id: number; x: number; y: number } | null = null;
  const unten = (e: PointerEvent) => {
    e.preventDefault();
    zug = { id: e.pointerId, x: e.clientX - lage.x, y: e.clientY - lage.y };
    griff.setPointerCapture(e.pointerId);
  };
  const bewegen = (e: PointerEvent) => {
    if (zug?.id !== e.pointerId) return;
    lage = { x: e.clientX - zug.x, y: e.clientY - zug.y };
    setzen();
    begrenzen();
  };
  const los = (e: PointerEvent) => {
    if (zug?.id !== e.pointerId) return;
    zug = null;
    gemerkt = { ...lage };
    speichern();
  };
  const zurueck = () => { gemerkt = { x: 0, y: 0 }; speichern(); anwenden(); };

  griff.addEventListener("pointerdown", unten);
  griff.addEventListener("pointermove", bewegen);
  griff.addEventListener("pointerup", los);
  griff.addEventListener("pointercancel", los);
  griff.addEventListener("dblclick", zurueck);
  window.addEventListener(ZURUECK, zurueck);
  // Nach Drehen des Geräts oder wenn ein Feld grösser wird, den Griff wieder ins Bild holen
  const beobachter = new ResizeObserver(() => { if (!zug) anwenden(); });
  beobachter.observe(rahmen);
  beobachter.observe(ziel);
  anwenden();
  return () => {
    beobachter.disconnect();
    griff.removeEventListener("pointerdown", unten);
    griff.removeEventListener("pointermove", bewegen);
    griff.removeEventListener("pointerup", los);
    griff.removeEventListener("pointercancel", los);
    griff.removeEventListener("dblclick", zurueck);
    window.removeEventListener(ZURUECK, zurueck);
  };
}

/** Griff eines Felds: verschiebt das nächste umgebende Element mit data-block */
export function Griff({ name, text }: { name: string; text: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const griff = ref.current;
    const ziel = griff?.closest<HTMLElement>("[data-block]"), rahmen = griff?.closest<HTMLElement>(".ik-karte");
    if (griff && ziel && rahmen) return verschiebbar(griff, ziel, rahmen, name);
  }, [name]);
  return <button ref={ref} type="button" className="ik-griff" aria-label={text} title={text}>✥</button>;
}
