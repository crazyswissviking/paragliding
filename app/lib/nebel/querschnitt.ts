// Querschnitt durch das Thunersee-Becken: aus einem Höhenprofil (Payerne-Sondierung oder Modell) werden Nebel-/Wolkenschichten,
// Temperaturen, Inversionen, Nullgradgrenze und Wind je Höhe bestimmt. Reine Rechenfunktionen, auch im Browser nutzbar.
import { nachHoehe } from "../lage/analyse";
import type { LageDaten, Sondierung } from "../lage/typen";
import type { ModellDaten, ModellStunde } from "./modell";
import type { RegionErgebnis } from "./typen";

export const SEE_HOEHE = 558; // Thunersee, m ü. M.
const KMH_PRO_KNOTEN = 1.852;

export type Wind = { dir: number; kmh: number }; // dir = Richtung, aus der der Wind kommt (Grad)
export type PPunkt = { h: number; t: number | null; td: number | null; wind: Wind | null };
export type Profil = { quelle: "sondierung" | "modell"; punkte: PPunkt[] }; // aufsteigend nach Höhe, erster Punkt = Seehöhe

export type SchichtArt = "nebel" | "hochnebel" | "wolke";
export type Schicht = { von: number; bis: number; art: SchichtArt; unsicher?: { von: number | null; bis: number | null }; quelle: string };
export type InversionQ = { basisH: number; obenH: number; dT: number };

export type Querschnitt = {
  id: string;
  titel: string; // z. B. «Jetzt»
  untertitel: string; // Quelle und Zeit
  quelle: "sondierung" | "modell";
  punkte: PPunkt[]; // für die Profil-Kurven (ausgedünnt)
  schichten: Schicht[];
  inversionen: InversionQ[];
  nullgrad: number[]; // Höhen der 0-°C-Durchgänge
  temps: { h: number; t: number }[]; // beschriftete Höhen
  winde: { h: number; dir: number; kmh: number }[];
  zusammenfassung: string[];
  hinweise: string[];
};

// ── Taupunkt (Magnus) ─────────────────────────────────────────────────────
export function taupunkt(t: number, rh: number): number {
  const a = 17.62, b = 243.12;
  const g = Math.log(Math.max(rh, 1) / 100) + (a * t) / (b + t);
  return (b * g) / (a - g);
}

// ── Interpolation ─────────────────────────────────────────────────────────
const zerlege = (w: Wind) => ({ u: -w.kmh * Math.sin((w.dir * Math.PI) / 180), v: -w.kmh * Math.cos((w.dir * Math.PI) / 180) });
const zusammen = (u: number, v: number): Wind => ({ kmh: Math.hypot(u, v), dir: (((Math.atan2(-u, -v) * 180) / Math.PI) % 360 + 360) % 360 });

export function bei(punkte: PPunkt[], h: number): { t: number | null; td: number | null; wind: Wind | null } | null {
  if (!punkte.length || h < punkte[0].h - 1 || h > punkte[punkte.length - 1].h + 1) return null;
  let i = punkte.findIndex((p) => p.h >= h);
  if (i <= 0) i = i === 0 ? 1 : punkte.length - 1;
  if (punkte.length === 1) return { t: punkte[0].t, td: punkte[0].td, wind: punkte[0].wind };
  const a = punkte[i - 1], b = punkte[i];
  const f = b.h === a.h ? 0 : Math.min(1, Math.max(0, (h - a.h) / (b.h - a.h)));
  const lin = (x: number | null, y: number | null) => (x != null && y != null ? x + (y - x) * f : x ?? y ?? null);
  let wind: Wind | null = null;
  if (a.wind && b.wind) {
    const ua = zerlege(a.wind), ub = zerlege(b.wind);
    wind = zusammen(ua.u + (ub.u - ua.u) * f, ua.v + (ub.v - ua.v) * f);
  } else wind = a.wind ?? b.wind ?? null;
  return { t: lin(a.t, b.t), td: lin(a.td, b.td), wind };
}

// ── Profile ───────────────────────────────────────────────────────────────
export function profilAusSondierung(s: Sondierung, seeH = SEE_HOEHE, maxH = 5000): Profil {
  const st = nachHoehe(s.stufen).filter((x) => x.h <= maxH);
  const pt: PPunkt[] = st.map((x) => ({
    h: x.h,
    t: x.t,
    td: x.td,
    wind: x.dir != null && x.kt != null ? { dir: x.dir, kmh: x.kt * KMH_PRO_KNOTEN } : null,
  }));
  const ueber = pt.filter((p) => p.h > seeH + 20);
  const boden = bei(pt, seeH) ?? { t: pt[0]?.t ?? null, td: pt[0]?.td ?? null, wind: pt[0]?.wind ?? null };
  return { quelle: "sondierung", punkte: [{ h: seeH, ...boden }, ...ueber] };
}

export type ModellStufe = { h: number | null; t: number | null; rh: number | null; kmh: number | null; dir: number | null };
export type ModellProfilEingabe = { t2: number | null; td2: number | null; kmh10: number | null; dir10: number | null; stufen: ModellStufe[] };

export function profilAusModell(m: ModellProfilEingabe, seeH = SEE_HOEHE): Profil {
  const punkte: PPunkt[] = [{ h: seeH, t: m.t2, td: m.td2, wind: m.kmh10 != null && m.dir10 != null ? { dir: m.dir10, kmh: m.kmh10 } : null }];
  const ueber = m.stufen
    .filter((s) => s.h != null && s.t != null && s.h > seeH + 60)
    .sort((a, b) => (a.h as number) - (b.h as number));
  for (const s of ueber) {
    punkte.push({
      h: s.h as number,
      t: s.t,
      td: s.t != null && s.rh != null ? taupunkt(s.t, s.rh) : null,
      wind: s.kmh != null && s.dir != null ? { dir: s.dir, kmh: s.kmh } : null,
    });
  }
  return { quelle: "modell", punkte };
}

// ── Schichten (Nebel, Hochnebel, Wolken) ──────────────────────────────────
export function schichten(profil: Profil, seeH = SEE_HOEHE): Schicht[] {
  const p = profil.punkte;
  const grenze = profil.quelle === "sondierung" ? 2 : 1.6;
  const feucht = (x: PPunkt) => x.t != null && x.td != null && x.t - x.td <= grenze && x.t > -30;
  const out: Schicht[] = [];
  let i = 0;
  while (i < p.length) {
    if (!feucht(p[i])) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < p.length && feucht(p[j + 1])) j++;
    // Ränder: halber Abstand zum nächsten trockenen Punkt, begrenzt
    const luecke = profil.quelle === "sondierung" ? 120 : 250;
    const von = i === 0 ? p[i].h : p[i].h - Math.min((p[i].h - p[i - 1].h) / 2, luecke);
    const bis = j === p.length - 1 ? p[j].h : p[j].h + Math.min((p[j + 1].h - p[j].h) / 2, luecke);
    if (bis - von >= 60 || i === 0) {
      const art: SchichtArt = von <= seeH + 120 ? "nebel" : von <= seeH + 800 ? "hochnebel" : "wolke";
      out.push({ von: Math.round(von), bis: Math.round(bis), art, quelle: profil.quelle === "sondierung" ? "Sondierung" : "Modell" });
    }
    i = j + 1;
  }
  return out;
}

export function inversionenProfil(profil: Profil, mindestDT = 1.5): InversionQ[] {
  const p = profil.punkte.filter((x) => x.t != null);
  const out: InversionQ[] = [];
  let i = 0;
  while (i < p.length - 1) {
    if ((p[i + 1].t as number) <= (p[i].t as number)) {
      i++;
      continue;
    }
    let top = i;
    let maxT = p[i].t as number;
    let j = i + 1;
    while (j < p.length && (p[j].t as number) >= (p[j - 1].t as number) - 0.3) {
      if ((p[j].t as number) >= maxT) {
        maxT = p[j].t as number;
        top = j;
      }
      j++;
    }
    const dT = maxT - (p[i].t as number);
    if (dT >= mindestDT && p[top].h - p[i].h >= 60) out.push({ basisH: Math.round(p[i].h), obenH: Math.round(p[top].h), dT: Math.round(dT * 10) / 10 });
    i = Math.max(top, i + 1);
  }
  return out;
}

export function nulldurchgaenge(profil: Profil): number[] {
  const p = profil.punkte.filter((x) => x.t != null);
  const out: number[] = [];
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1].t as number, b = p[i].t as number;
    if ((a <= 0 && b > 0) || (a > 0 && b <= 0)) out.push(Math.round(p[i - 1].h + ((0 - a) / (b - a)) * (p[i].h - p[i - 1].h)));
  }
  return out;
}

// ── Beschriftete Höhen ────────────────────────────────────────────────────
const RICHT = ["N", "NNO", "NO", "ONO", "O", "OSO", "SO", "SSO", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const richtungKurz = (g: number) => RICHT[Math.round((((g % 360) + 360) % 360) / 22.5) % 16];

export function beschriftungsHoehen(seeH: number, maxH: number): number[] {
  const hs = [seeH];
  for (const h of [1000, 1500, 2000, 2500, 3000, 3500, 4000]) if (h > seeH + 200 && h <= maxH) hs.push(h);
  return hs;
}

export type NebelWebcam = { von: number | null; bis: number | null } | null;

export type QuerschnittOptionen = { id: string; titel: string; untertitel: string; nebelWebcam?: NebelWebcam; maxH?: number; seeH?: number };

export function querschnittAus(profil: Profil, o: QuerschnittOptionen): Querschnitt {
  const seeH = o.seeH ?? SEE_HOEHE;
  const maxH = Math.min(o.maxH ?? 3600, profil.punkte.length ? profil.punkte[profil.punkte.length - 1].h : seeH);
  let sch = schichten(profil, seeH);
  const hinweise: string[] = [];

  // Webcams (Jetzt-Lage) bestimmen die Nebelobergrenze genauer als die Sondierung von Payerne
  const w = o.nebelWebcam;
  if (w && (w.von != null || w.bis != null)) {
    const unten = w.von ?? seeH;
    const oben = w.bis != null ? Math.round((unten + w.bis) / 2) : unten;
    sch = sch.filter((s) => !(s.art === "nebel" || (s.von <= oben + 100 && s.bis >= seeH)));
    sch.unshift({ von: seeH, bis: Math.max(oben, seeH + 50), art: "nebel", unsicher: { von: w.von, bis: w.bis }, quelle: "Webcams" });
    hinweise.push("Nebelobergrenze aus den Webcams (Pegel auf verschiedenen Höhen) geschätzt, nicht aus der Sondierung.");
  }
  sch.sort((a, b) => a.von - b.von);

  const inv = inversionenProfil(profil);
  const nullgrad = nulldurchgaenge(profil);
  const temps = beschriftungsHoehen(seeH, maxH)
    .map((h) => ({ h, t: bei(profil.punkte, h)?.t ?? null }))
    .filter((x): x is { h: number; t: number } => x.t != null)
    .map((x) => ({ h: x.h, t: Math.round(x.t * 10) / 10 }));
  const winde = beschriftungsHoehen(seeH, maxH)
    .map((h) => ({ h, w: bei(profil.punkte, h)?.wind ?? null }))
    .filter((x): x is { h: number; w: Wind } => x.w != null)
    .map((x) => ({ h: x.h, dir: Math.round(x.w.dir), kmh: Math.round(x.w.kmh) }));

  // Zusammenfassung in Worten
  const z: string[] = [];
  const nebel = sch.find((s) => s.art === "nebel");
  const hoch = sch.filter((s) => s.art === "hochnebel");
  const wolken = sch.filter((s) => s.art === "wolke");
  if (nebel) z.push(`Nebel vom See bis ca. ${Math.round(nebel.bis / 50) * 50} m${nebel.unsicher && nebel.unsicher.von != null && nebel.unsicher.bis != null ? ` (Spanne ${Math.round(nebel.unsicher.von / 50) * 50}–${Math.round(nebel.unsicher.bis / 50) * 50} m)` : ""}.`);
  else z.push("Kein Nebel am See.");
  for (const s of hoch) z.push(`Hochnebel/tiefe Wolken: Untergrenze ${Math.round(s.von / 50) * 50} m, Obergrenze ${Math.round(s.bis / 50) * 50} m.`);
  for (const s of wolken) z.push(`Wolkenschicht: Untergrenze ${Math.round(s.von / 50) * 50} m, Obergrenze ${Math.round(s.bis / 50) * 50} m.`);
  if (!wolken.length && !hoch.length) z.push("Keine geschlossene Wolkenschicht im Profil.");
  const t0 = profil.punkte[0]?.t;
  if (t0 != null) z.push(`Temperatur am See ${t0.toFixed(1).replace("-", "−")} °C${nullgrad.length ? `, 0 °C bei ${nullgrad.map((h) => `${Math.round(h / 50) * 50} m`).join(" und ")}` : ""}.`);
  for (const i of inv.slice(0, 2)) z.push(`Inversion ${Math.round(i.basisH / 50) * 50}–${Math.round(i.obenH / 50) * 50} m (+${i.dT} K): darunter kühler, Nebel/Kaltluft bleibt gefangen.`);
  const wo = winde.filter((x) => x.h >= 1500)[0] ?? winde[winde.length - 1];
  const wu = winde[0];
  if (wu && wo && wu !== wo) z.push(`Wind am See ${richtungKurz(wu.dir)} ${wu.kmh} km/h, auf ${wo.h} m ${richtungKurz(wo.dir)} ${wo.kmh} km/h.`);

  if (profil.quelle === "modell") hinweise.push("Modellprofil (Open-Meteo): Höhenauflösung grob, Schichten auf ca. ±200 m genau.");
  else hinweise.push("Radiosonde Payerne liegt rund 45 km westlich – das Profil gilt für das Mittelland, im Oberland können Werte abweichen.");

  // Profilpunkte für die Kurven: ausgedünnt auf höchstens ~60 Punkte bis maxH
  const bis = profil.punkte.filter((p) => p.h <= maxH + 150);
  const schritt = Math.max(1, Math.ceil(bis.length / 60));
  const punkte = bis.filter((_, i) => i % schritt === 0 || i === bis.length - 1);

  return { id: o.id, titel: o.titel, untertitel: o.untertitel, quelle: profil.quelle, punkte, schichten: sch, inversionen: inv, nullgrad, temps, winde, zusammenfassung: z, hinweise };
}

// ── Zeitschritte (Jetzt, Nacht, Morgen früh, Mittag) ──────────────────────
const ortsKey = (ms: number) => new Date(ms).toLocaleString("sv-SE", { timeZone: "Europe/Zurich" }).slice(0, 16).replace(" ", "T");

/** Nächste Modellstunde mit der gegebenen Ortsstunde (0–23), die nicht vor «jetzt» liegt. */
export function naechsteStunde(stunden: ModellStunde[], stunde: number, jetztMs: number): ModellStunde | null {
  const ab = ortsKey(jetztMs).slice(0, 13); // YYYY-MM-DDTHH
  const kand = stunden.filter((h) => Number(h.zeit.slice(11, 13)) === stunde && h.zeit.slice(0, 13) >= ab);
  return kand[0] ?? null;
}

export function profilAusStunde(h: ModellStunde): Profil {
  return profilAusModell({ t2: h.t, td2: h.td, kmh10: h.wind, dir10: h.dir10, stufen: h.stufen });
}

const wochentag = (zeit: string) => new Date(`${zeit.slice(0, 10)}T12:00:00Z`).toLocaleDateString("de-CH", { weekday: "short", timeZone: "UTC" });

export function querschnitteAus(e: { lage: LageDaten | null; modell: ModellDaten | null; thun: RegionErgebnis | null; jetztMs: number }): Querschnitt[] {
  const out: Querschnitt[] = [];
  const th = e.thun;
  const web: NebelWebcam = th && th.jetzt.klasse === "nebel" && th.jetzt.obergrenze ? th.jetzt.obergrenze : null;
  const stunden = e.modell?.thun ?? [];

  const s = e.lage?.sondierung;
  if (s && s.stufen.length > 2) {
    const alterH = (e.jetztMs - Date.parse(s.zeit)) / 3.6e6;
    const lokal = new Date(s.zeit).toLocaleString("de-CH", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zurich" });
    const q = querschnittAus(profilAusSondierung(s), {
      id: "jetzt",
      titel: "Jetzt",
      untertitel: `Radiosonde Payerne ${lokal} Uhr${alterH >= 1 ? ` (vor ${Math.round(alterH)} h)` : ""}${web ? " + Webcams" : ""}`,
      nebelWebcam: web,
    });
    if (alterH > 8) q.hinweise.push(`Die Sondierung ist ${Math.round(alterH)} Stunden alt – Schichten können sich seither verändert haben.`);
    out.push(q);
  } else {
    const jetzt = naechsteStunde(stunden, Number(ortsKey(e.jetztMs).slice(11, 13)), e.jetztMs);
    if (jetzt)
      out.push(querschnittAus(profilAusStunde(jetzt), { id: "jetzt", titel: "Jetzt", untertitel: `Modell Open-Meteo ${jetzt.zeit.slice(11, 16)} Uhr (keine Sondierung verfügbar)${web ? " + Webcams" : ""}`, nebelWebcam: web }));
  }

  const schritte: [string, string, number][] = [
    ["nacht", "Heute Nacht", 23],
    ["frueh", "Morgen früh", 7],
    ["mittag", "Mittag", 13],
  ];
  const benutzt = new Set<string>();
  for (const [id, titel, std] of schritte) {
    const h = naechsteStunde(stunden, std, e.jetztMs);
    if (!h || benutzt.has(h.zeit)) continue;
    benutzt.add(h.zeit);
    out.push(querschnittAus(profilAusStunde(h), { id, titel, untertitel: `Modell Open-Meteo, ${wochentag(h.zeit)} ${h.zeit.slice(11, 16)} Uhr`, maxH: 3600 }));
  }
  return out;
}
