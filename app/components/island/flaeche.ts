// Farbfläche (Niederschlag) auf einem Canvas über der Karte: grob rechnen, weich hochskalieren.
import type { Map as MapLibreMap } from "maplibre-gl";

export type Farbe = [number, number, number, number]; // r, g, b, Deckkraft 0…1

/** Zeichnet die Fläche und folgt der Karte; `farbeBei` = null leert sie. Rückgabe: Aufräumen. */
export function flaecheZeichnen(cv: HTMLCanvasElement, m: MapLibreMap, farbeBei: ((lat: number, lng: number) => Farbe | null) | null): (() => void) | undefined {
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  if (!farbeBei) { ctx.clearRect(0, 0, cv.width, cv.height); return; }
  const ZELLE = 8;
  const klein = document.createElement("canvas");
  const kctx = klein.getContext("2d");
  if (!kctx) return;
  let raf = 0;
  const zeichne = () => {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const sp = Math.ceil(w / ZELLE), ze = Math.ceil(h / ZELLE);
    klein.width = sp; klein.height = ze;
    const bild = kctx.createImageData(sp, ze);
    for (let y = 0; y < ze; y++) {
      for (let x = 0; x < sp; x++) {
        const ll = m.unproject([x * ZELLE + ZELLE / 2, y * ZELLE + ZELLE / 2]);
        const c = farbeBei(ll.lat, ll.lng);
        if (!c) continue;
        const i = (y * sp + x) * 4;
        bild.data[i] = c[0]; bild.data[i + 1] = c[1]; bild.data[i + 2] = c[2]; bild.data[i + 3] = Math.round(c[3] * 255);
      }
    }
    kctx.putImageData(bild, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(klein, 0, 0, sp, ze, 0, 0, sp * ZELLE, ze * ZELLE);
  };
  const plane = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(zeichne); };
  plane();
  m.on("move", plane);
  m.on("resize", plane);
  const ro = new ResizeObserver(plane);
  ro.observe(cv);
  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    m.off("move", plane);
    m.off("resize", plane);
  };
}
