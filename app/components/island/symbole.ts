// Zeichnerische Helfer für die Island-Karte: Vulkan-Symbol (Erdbeben) und Wetter-Marker (HTML) – nur im Browser benutzt.
import type { Wettersymbol } from "../../lib/island/wettersymbol";
import type { Mond } from "../../lib/island/zeit";

/** Mond mit dem aktuell beleuchteten Anteil (Ansicht von der Nordhalbkugel: zunehmend = rechts hell) */
function mondSvg(mond: Mond, px: number): SVGSVGElement {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "-12 -12 24 24");
  svg.setAttribute("width", String(px));
  svg.setAttribute("height", String(px));
  svg.setAttribute("data-mond", `${Math.round(mond.anteil * 100)}${mond.zunehmend ? "+" : "-"}`);
  svg.style.flex = "none";
  const teil = (tag: string, a: Record<string, string>) => {
    const k = document.createElementNS(NS, tag);
    for (const [n, w] of Object.entries(a)) k.setAttribute(n, w);
    svg.append(k);
  };
  teil("circle", { r: "11", fill: "#34435f" });
  const rx = (11 * Math.abs(1 - 2 * mond.anteil)).toFixed(2);
  teil("path", { d: `M0,-11A11,11 0 0 1 0,11A${rx},11 0 0 ${mond.anteil > 0.5 ? 1 : 0} 0,-11Z`, fill: "#ffd95e", ...(mond.zunehmend ? {} : { transform: "scale(-1,1)" }) });
  teil("circle", { r: "11", fill: "none", stroke: "#22304a", "stroke-width": "0.8" });
  return svg;
}

/** Wettersymbol als Element; nachts tritt der Mond an die Stelle der Sonne */
export function symbolElement(s: Wettersymbol, mond: Mond | null, px: number): HTMLElement {
  const e = document.createElement("span");
  e.style.cssText = "position:relative;display:inline-flex;align-items:center;line-height:1";
  const klar = s.text === "wetter.sonnig", teils = s.text === "wetter.heiter" || s.text === "wetter.wolkig";
  if (mond && (klar || teils)) {
    e.append(mondSvg(mond, px));
    if (teils) {
      const w = document.createElement("span");
      w.textContent = "☁️";
      w.style.cssText = `position:absolute;right:${-px * 0.2}px;bottom:${-px * 0.15}px;font-size:${Math.round(px * (s.text === "wetter.wolkig" ? 0.8 : 0.55))}px;line-height:1`;
      e.append(w);
    }
  } else e.append(mond && s.text === "wetter.regenLeicht" ? "🌧️" : s.emoji); // 🌦️ enthält eine Sonne
  return e;
}

/** Kleiner Vulkan mit Lavaflamme; Farbe nach Magnitude */
export function vulkanBild(farbe: string): ImageData {
  const c = document.createElement("canvas");
  c.width = c.height = 44;
  const g = c.getContext("2d")!;
  const kegel = () => {
    g.beginPath();
    g.moveTo(4, 38); g.lineTo(16, 16); g.lineTo(28, 16); g.lineTo(40, 38);
    g.closePath();
  };
  const flamme = () => {
    g.beginPath();
    g.moveTo(16, 16); g.quadraticCurveTo(15, 9, 19, 5); g.quadraticCurveTo(20, 10, 22, 8); g.quadraticCurveTo(23, 5, 25, 2);
    g.quadraticCurveTo(29, 9, 28, 16);
    g.closePath();
  };
  g.lineJoin = "round";
  g.lineWidth = 6; g.strokeStyle = "#fff"; // heller Rand, damit das Symbol auf jeder Karte lesbar ist
  kegel(); g.stroke(); flamme(); g.stroke();
  g.fillStyle = farbe; kegel(); g.fill();
  g.fillStyle = "#ffb300"; flamme(); g.fill();
  g.fillStyle = "#ff5a1f"; g.beginPath(); g.moveTo(19, 16); g.quadraticCurveTo(21, 10, 23, 12); g.quadraticCurveTo(25, 11, 25, 16); g.closePath(); g.fill();
  g.strokeStyle = "rgba(0,0,0,0.35)"; g.lineWidth = 1.5; kegel(); g.stroke();
  return g.getImageData(0, 0, 44, 44);
}

const RAHMEN = ["#ffffff", "#f2c200", "#d93025"];
const PUNKTE = ["", "#82c8ff", "#3278f0", "#8c32c8"];

/** Marker: Symbol im Kreis (Rahmenfarbe = Gefahr), Windabzeichen, Niederschlagspunkte, Name und Temperatur */
export function ortElement(name: string, s: Wettersymbol, tempText: string, titel: string, mond: Mond | null = null): HTMLElement {
  const e = document.createElement("button");
  e.type = "button";
  e.title = titel;
  e.setAttribute("aria-label", titel);
  // Kein «all:unset»: die Positionierung (absolute) setzt MapLibre über die Klasse maplibregl-marker
  e.style.cssText = "background:none;border:0;padding:0;margin:0;outline-offset:2px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:2px;cursor:pointer;font:600 11px system-ui,sans-serif;color:#0b1b2e";
  const kreis = document.createElement("div");
  kreis.style.cssText = `position:relative;width:46px;height:46px;border-radius:50%;background:#fff;border:3px solid ${s.gefahr ? RAHMEN[s.gefahr] : "#c6d6e6"};box-shadow:0 1px 6px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;font-size:26px;line-height:1`;
  kreis.append(symbolElement(s, mond, 28));
  if (s.wind) {
    const w = document.createElement("span");
    w.textContent = s.wind === 2 ? "💨💨" : "💨";
    w.style.cssText = `position:absolute;right:-12px;top:-8px;background:${s.wind === 2 ? "#d93025" : "#f2c200"};border-radius:10px;padding:1px 3px;font-size:11px;line-height:1.2;box-shadow:0 1px 3px rgba(0,0,0,.3)`;
    kreis.append(w);
  }
  e.append(kreis);
  if (s.stufe) {
    const reihe = document.createElement("div");
    reihe.style.cssText = "display:flex;gap:3px;margin-top:1px";
    for (let i = 1; i <= s.stufe; i++) {
      const p = document.createElement("span");
      p.style.cssText = `width:7px;height:7px;border-radius:50%;background:${PUNKTE[s.stufe]};border:1px solid #fff;box-shadow:0 0 2px rgba(0,0,0,.4)`;
      reihe.append(p);
    }
    e.append(reihe);
  }
  const l = document.createElement("div");
  l.textContent = `${name} · ${tempText}`;
  l.style.cssText = "background:rgba(255,255,255,.92);border-radius:8px;padding:0 6px;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,.25)";
  e.append(l);
  return e;
}

// Startplatz: Ring mit gefüllten Sektoren der fliegbaren Windrichtungen (Index 0 = N, je 22,5°)
export function startplatzBild(richtungen: number[], farbe: string): ImageData {
  const c = document.createElement("canvas");
  c.width = c.height = 52;
  const x = c.getContext("2d")!;
  x.translate(26, 26);
  x.beginPath(); x.arc(0, 0, 21, 0, Math.PI * 2); x.fillStyle = "rgba(255,255,255,0.88)"; x.fill();
  x.fillStyle = farbe;
  for (const r of richtungen) {
    const mitte = (r * 22.5 - 90) * (Math.PI / 180), halb = 11.6 * (Math.PI / 180);
    x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 21, mitte - halb, mitte + halb); x.closePath(); x.fill();
  }
  x.beginPath(); x.arc(0, 0, 21, 0, Math.PI * 2); x.lineWidth = 4.5; x.strokeStyle = farbe; x.stroke();
  return x.getImageData(0, 0, 52, 52);
}

/** Grosser Buchstabe für ein Druckzentrum; `pfeil` zeigt die Richtung, wenn es ausserhalb des Ausschnitts liegt */
export function druckElement(buchstabe: string, farbe: string, hpa: number, pfeil: number | null): HTMLElement {
  const e = document.createElement("div");
  const gross = pfeil == null;
  e.style.cssText = "position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;line-height:1;font-family:system-ui,sans-serif;white-space:nowrap";
  e.dataset.druck = buchstabe;
  const b = document.createElement("div");
  b.textContent = buchstabe;
  b.style.cssText = `font-size:${gross ? 56 : 40}px;font-weight:900;color:${farbe};text-shadow:0 0 3px #fff,0 0 3px #fff,0 0 8px #fff`;
  const t = document.createElement("div");
  t.textContent = `${hpa} hPa`;
  t.style.cssText = `font-size:10px;font-weight:700;color:${farbe};background:rgba(255,255,255,.9);border-radius:8px;padding:2px 6px`;
  if (pfeil != null) {
    const p = document.createElement("span");
    p.textContent = "➤";
    p.style.cssText = `display:inline-block;margin-right:3px;transform:rotate(${pfeil}rad)`;
    t.prepend(p);
  }
  e.append(b, t);
  return e;
}
