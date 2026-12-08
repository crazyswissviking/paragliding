// Auswertung: Kameras + Stationen + Sondierung + MeteoSchweiz-Text + Modell → Nebellage je Region.
// Idee: Jede Kamera/Station ist ein «Pegel» auf einer bestimmten Höhe. Steckt der tiefe Pegel im Nebel und der höhere ist frei,
// liegt die Obergrenze dazwischen.
import { feuchteSchichten, textFakten } from "../lage/analyse";
import type { LageDaten } from "../lage/typen";
import type { Station } from "../messnetz/typen";
import type { ModellStunde, ModellDaten } from "./modell";
import { distanzKm, REGIONEN, type RegionDef } from "./regionen";
import { KAMERAS } from "./kameras";
import type { Ampel, Beleg, HimmelUrteil, KameraErgebnis, RegionErgebnis, Urteil, Zeitfenster } from "./typen";

type Eingabe = {
  kameras: KameraErgebnis[];
  stationen: Station[];
  lage: LageDaten | null;
  modell: ModellDaten | null;
  jetztMs: number;
};

const runde50 = (h: number) => Math.round(h / 50) * 50;

// ── Taupunkt (Magnus) ─────────────────────────────────────────────────────
export function taupunkt(t: number, rh: number): number {
  const a = 17.62, b = 243.12;
  const g = Math.log(Math.max(rh, 1) / 100) + (a * t) / (b + t);
  return (b * g) / (a - g);
}

// ── Modell: Nebelstunden ──────────────────────────────────────────────────
export type Nebelstufe = 0 | 1 | 2; // 0 kein, 1 Nebelgefahr (feucht/windschwach), 2 Nebel (Sicht < 1 km)

export function nebelStufe(h: ModellStunde): Nebelstufe {
  const spread = h.t != null && h.td != null ? h.t - h.td : h.rh != null ? 100 - h.rh : null; // grob: 1 % ≈ 0.2 K
  const sicht = h.sicht;
  if (sicht != null && sicht < 1000 && (spread == null || spread <= 2.2)) return 2;
  if (spread != null && spread <= 0.8 && (h.wind ?? 0) <= 10) return 2;
  let p = 0;
  if (spread != null) p += spread <= 1.5 ? 2 : spread <= 2.5 ? 1 : 0;
  if (p === 0) return 0;
  if ((h.wind ?? 0) <= 8) p += 1;
  if (sicht != null && sicht < 3000) p += 1;
  if ((h.tief ?? 0) >= 80) p += 1;
  return p >= 3 ? 1 : 0;
}

// Obergrenze der Feuchteschicht laut Modell (grobe Stufen über 925/850 hPa)
export function modellObergrenze(h: ModellStunde, tal: number): { von: number | null; bis: number | null } | null {
  if (h.h925 == null) return null;
  const f925 = h.rh925 ?? 0;
  const f850 = h.rh850 ?? 0;
  if (f925 < 88) return { von: tal, bis: Math.round(h.h925) };
  if (f850 < 88 && h.h850 != null) return { von: Math.round(h.h925), bis: Math.round(h.h850) };
  return h.h850 != null ? { von: Math.round(h.h850), bis: null } : null;
}

const zeitKey = (ms: number) => new Date(ms).toLocaleString("sv-SE", { timeZone: "Europe/Zurich" }).slice(0, 16).replace(" ", "T");
const stundeAusZeit = (z: string) => Number(z.slice(11, 13));
const datumAusZeit = (z: string) => z.slice(0, 10);
const hhmm = (z: string) => z.slice(11, 16);

function plusTage(datum: string, tage: number): string {
  const d = new Date(`${datum}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + tage);
  return d.toISOString().slice(0, 10);
}

const AMPEL_RANG: Record<Ampel, number> = { unbekannt: -1, gruen: 0, gelb: 1, orange: 2, rot: 3 };
const schlimmer = (a: Ampel, b: Ampel) => (AMPEL_RANG[b] > AMPEL_RANG[a] ? b : a);

// ── Zeitfenster aus Modellstunden ─────────────────────────────────────────
export function fenster(titel: string, stunden: ModellStunde[]): Zeitfenster | null {
  if (!stunden.length) return null;
  const stufen = stunden.map(nebelStufe);
  const nebel = stufen.filter((s) => s === 2).length;
  const gefahr = stufen.filter((s) => s >= 1).length;
  const anteil = gefahr / stunden.length;
  let ampel: Ampel = "gruen";
  if (anteil >= 0.5) ampel = "rot";
  else if (anteil >= 0.25 || nebel >= 3) ampel = "orange";
  else if (gefahr >= 1) ampel = "gelb";
  const erste = stufen.findIndex((s) => s >= 1);
  const beginn = erste >= 0 ? hhmm(stunden[erste].zeit) : null;
  const minSpread = stunden.reduce((m, h) => (h.t != null && h.td != null ? Math.min(m, h.t - h.td) : m), 99);
  let text: string;
  if (gefahr === 0) text = minSpread < 99 ? `Kein Nebel erwartet (kleinster Abstand Temperatur–Taupunkt ${minSpread.toFixed(1)} K).` : "Kein Nebel erwartet.";
  else if (anteil >= 0.5) text = `Nebel sehr wahrscheinlich: ${gefahr} von ${stunden.length} Stunden betroffen${beginn ? `, ab ca. ${beginn}` : ""}.`;
  else if (anteil >= 0.25) text = `Nebel wahrscheinlich: ${gefahr} von ${stunden.length} Stunden betroffen${beginn ? `, ab ca. ${beginn}` : ""}.`;
  else text = `Stellenweise Nebelgefahr: ${gefahr} von ${stunden.length} Stunden${beginn ? `, ab ca. ${beginn}` : ""}.`;
  return { titel, ampel, nebelStunden: gefahr, stunden: stunden.length, beginn, text };
}

// Wann löst sich der Nebel am Vormittag/Mittag auf? (erste Stunde ohne Nebelgefahr, nach Nebel am Morgen)
export function aufloesung(stunden: ModellStunde[]): string | null {
  const stufen = stunden.map(nebelStufe);
  const morgens = stunden.findIndex((h) => stundeAusZeit(h.zeit) >= 8);
  if (morgens < 0 || stufen[morgens] === 0) return null;
  for (let i = morgens + 1; i < stunden.length; i++) {
    if (stufen[i] === 0 && stundeAusZeit(stunden[i].zeit) <= 15) return `Auflösung laut Modell gegen ca. ${hhmm(stunden[i].zeit)}`;
  }
  return "Laut Modell hält sich der Nebel bis in den Nachmittag oder ganzen Tag";
}

// ── Belege (Kameras und Stationen als Pegel) ──────────────────────────────
const kameraHoehen = new Map(KAMERAS.map((k) => [k.id, k]));

export function kameraBeleg(k: KameraErgebnis): Beleg {
  const basis = { typ: "kamera" as const, name: k.name, hoehe: k.hoehe, link: k.seite, himmel: k.himmel, lat: k.lat, lng: k.lng };
  if (!k.ok || !k.klasse) return { ...basis, urteil: "keine", text: k.fehler ? `Bild nicht abrufbar (${k.fehler})` : "kein Bild" };
  const m: Record<string, [Urteil, string]> = {
    im_nebel: ["nebel", "Kamera steckt im Nebel/in der Wolke"],
    nebelmeer: ["ueber", "Kamera über einer geschlossenen hellen Fläche (Nebelmeer?)"],
    decke: ["decke", "geschlossene graue Decke über der Kamera"],
    dunst: ["dunst", "dunstig, eingeschränkte Fernsicht"],
    klar: ["frei", "klare Sicht"],
    dunkel: ["keine", "zu dunkel für eine Aussage"],
  };
  const [urteil, text] = m[k.klasse];
  return { ...basis, urteil, text };
}

export function stationBeleg(s: Station): Beleg | null {
  if (s.temp == null || s.feuchte == null || s.hoehe == null) return null;
  const spread = s.temp - taupunkt(s.temp, s.feuchte);
  let urteil: Urteil;
  let text: string;
  if (s.feuchte >= 96 || spread <= 0.8) {
    urteil = "nebel";
    text = `${s.feuchte.toFixed(0)} % Feuchte, ${s.temp.toFixed(1)} °C → gesättigt`;
  } else if (s.feuchte <= 88) {
    urteil = "frei";
    text = `${s.feuchte.toFixed(0)} % Feuchte, ${s.temp.toFixed(1)} °C → trocken genug`;
  } else {
    urteil = "dunst";
    text = `${s.feuchte.toFixed(0)} % Feuchte, ${s.temp.toFixed(1)} °C → feucht`;
  }
  return { typ: "station", name: s.name, hoehe: Math.round(s.hoehe), urteil, text, lat: s.lat, lng: s.lng };
}

const FRISCH_MS = 90 * 60 * 1000;

export function stationenInRegion(stationen: Station[], r: RegionDef, jetztMs: number): Station[] {
  const liste = stationen
    .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng) && distanzKm(r.lat, r.lng, s.lat, s.lng) <= r.radiusKm)
    .filter((s) => s.zeit != null && jetztMs - Date.parse(s.zeit) <= FRISCH_MS)
    .filter((s) => s.temp != null && s.feuchte != null && s.hoehe != null && (s.hoehe as number) < 2600);
  // pro Höhenband eine Station bevorzugen: sortiert nach Höhe, höchstens 6
  liste.sort((a, b) => (a.hoehe as number) - (b.hoehe as number));
  const aus: Station[] = [];
  for (const s of liste) {
    const letzte = aus[aus.length - 1];
    if (!letzte || (s.hoehe as number) - (letzte.hoehe as number) >= 150) aus.push(s);
  }
  return aus.slice(0, 6);
}

// Schneefläche statt Nebelmeer: hohe Kamera zählt nur mit Rückhalt im Tal
export function pruefeNebelmeer(belege: Beleg[], modellJetzt: Nebelstufe | null): Beleg[] {
  const talStuetze =
    belege.some((b) => b.hoehe != null && b.hoehe < 1300 && (b.urteil === "nebel" || b.urteil === "decke" || b.urteil === "dunst")) || modellJetzt === 2;
  return belege.map((b) => {
    if (b.typ === "kamera" && b.urteil === "ueber" && (b.hoehe ?? 0) > 1400 && !talStuetze) {
      return { ...b, urteil: "keine", text: "helle Fläche – ohne Bestätigung aus dem Tal nicht als Nebelmeer gewertet (Schnee möglich)" };
    }
    return b;
  });
}

type Klasse = RegionErgebnis["jetzt"]["klasse"];

export function jetztUrteil(r: RegionDef, belege: Beleg[], modellJetzt: Nebelstufe | null, textOG: [number, number] | null, sondierungOG: [number, number] | null): { klasse: Klasse; obergrenze: { von: number | null; bis: number | null } | null; titel: string; text: string } {
  const gueltig = belege.filter((b) => b.urteil !== "keine" && b.hoehe != null) as (Beleg & { hoehe: number })[];
  const tief = gueltig.filter((b) => b.hoehe <= r.tal + 450).sort((a, b) => a.hoehe - b.hoehe);
  const nebelTief = tief.filter((b) => b.urteil === "nebel");
  const freiTief = tief.filter((b) => b.urteil === "frei");
  const ueber = gueltig.filter((b) => b.urteil === "ueber");
  const decken = gueltig.filter((b) => b.urteil === "decke");

  let klasse: Klasse;
  if (nebelTief.length > freiTief.length || (nebelTief.length > 0 && freiTief.length === 0)) klasse = "nebel";
  else if (freiTief.length > 0 && nebelTief.length === 0) klasse = decken.length ? "decke" : "frei";
  else if (ueber.length) klasse = "nebel";
  else if (nebelTief.length && freiTief.length) klasse = "nebel"; // Gleichstand: vorsichtig
  else if (decken.length) klasse = "decke";
  else if (modellJetzt === 2) klasse = "nebel";
  else if (modellJetzt === 0 && gueltig.length === 0) klasse = "unklar";
  else klasse = gueltig.length ? "frei" : "unklar";
  // frei-Urteil nur, wenn das Modell nicht klar widerspricht
  if (klasse === "frei" && modellJetzt === 2 && tief.length === 0) klasse = "unklar";

  // Obergrenze aus den Pegeln
  let obergrenze: { von: number | null; bis: number | null } | null = null;
  if (klasse === "nebel" || klasse === "decke") {
    const lo = Math.max(-Infinity, ...gueltig.filter((b) => b.urteil === "nebel").map((b) => b.hoehe));
    const von = Number.isFinite(lo) ? lo : null;
    const obere = gueltig.filter((b) => (b.urteil === "frei" || b.urteil === "ueber") && (von == null || b.hoehe > von)).map((b) => b.hoehe);
    const bis = obere.length ? Math.min(...obere) : null;
    if (von != null || bis != null) obergrenze = { von, bis };
    // MeteoSchweiz-Text bzw. Payerne ergänzen (nur wenn mit den Pegeln vereinbar)
    const ref = textOG ?? sondierungOG;
    if (ref) {
      const [a, b] = ref;
      const vonOk = von == null || b >= von - 150;
      const bisOk = bis == null || a <= bis + 150;
      if (vonOk && bisOk) {
        obergrenze = { von: Math.max(von ?? a, a), bis: Math.min(bis ?? b, b) };
        if (obergrenze.von != null && obergrenze.bis != null && obergrenze.von > obergrenze.bis) obergrenze = { von: Math.min(a, b), bis: Math.max(a, b) };
      } else if (!obergrenze) {
        obergrenze = { von: a, bis: b };
      }
    }
  }

  const bereich = obergrenze
    ? obergrenze.von != null && obergrenze.bis != null
      ? `${runde50(obergrenze.von)} bis ${runde50(obergrenze.bis)} m`
      : obergrenze.bis != null
        ? `unter ${runde50(obergrenze.bis)} m`
        : obergrenze.von != null
          ? `über ${runde50(obergrenze.von)} m`
          : null
    : null;
  const titel =
    klasse === "nebel" ? (ueber.length && nebelTief.length === 0 ? "Nebelmeer" : "Nebel im Tal") : klasse === "decke" ? "Hochnebel/Wolkendecke" : klasse === "frei" ? "Kein Nebel" : "Unklar";
  const text =
    klasse === "nebel"
      ? `Das Tal ist im Nebel${bereich ? `, Obergrenze ${bereich}` : ""}.`
      : klasse === "decke"
        ? "Geschlossene graue Decke über den tieferen Lagen."
        : klasse === "frei"
          ? "Die Pegel im Tal zeigen klare Sicht."
          : "Zu wenig verwertbare Pegel für eine sichere Aussage.";
  return { klasse, obergrenze, titel, text };
}

// ── Himmel über dem Nebel ─────────────────────────────────────────────────
// Aus dem oberen Bilddrittel der Kameras: blauer Himmel oder Wolken/Nebeldecke? Liegt Nebel im Tal, zählen nur Kameras
// oberhalb der Nebelgrenze (die darunter sehen den Himmel nicht); sonst alle Kameras der Region.
export function himmelRegion(kameras: KameraErgebnis[], klasse: Klasse, og: { von: number | null; bis: number | null } | null): HimmelUrteil {
  const brauchbar = kameras.filter((k) => k.ok && (k.himmel === "blau" || k.himmel === "teils" || k.himmel === "bedeckt" || k.himmel === "wolke"));
  const grenze = og ? (og.bis ?? og.von) : null;
  const nebelLage = klasse === "nebel" || klasse === "decke";
  const darueber = nebelLage && grenze != null ? brauchbar.filter((k) => k.hoehe >= grenze) : [];
  const ueberNebel = darueber.length > 0;
  const gruppe = ueberNebel ? darueber : nebelLage ? [] : brauchbar;
  if (!gruppe.length) {
    return {
      klasse: "unklar",
      ueberNebel: false,
      anzahl: 0,
      text: nebelLage ? "Keine Kamera oberhalb der Nebelgrenze mit verwertbarem Bild – Himmel darüber unklar." : "Keine verwertbaren Kamerabilder (Nacht oder Ausfall) – Himmel nicht beurteilbar.",
    };
  }
  const n = gruppe.length;
  const blau = gruppe.filter((k) => k.himmel === "blau").length + 0.5 * gruppe.filter((k) => k.himmel === "teils").length;
  const wolke = gruppe.filter((k) => k.himmel === "bedeckt" || k.himmel === "wolke").length + 0.5 * gruppe.filter((k) => k.himmel === "teils").length;
  const kl: HimmelUrteil["klasse"] = blau / n >= 2 / 3 ? "blau" : wolke / n >= 2 / 3 ? "bedeckt" : "gemischt";
  const ab = Math.min(...gruppe.map((k) => k.hoehe));
  const wo = ueberNebel ? "Über dem Nebel" : "In der Region";
  const textKl = { blau: "blauer Himmel", bedeckt: "bedeckt (Wolken- oder Nebeldecke)", gemischt: "teils bewölkt" }[kl];
  const zahl = `${gruppe.filter((k) => (kl === "blau" ? k.himmel === "blau" : kl === "bedeckt" ? k.himmel === "bedeckt" || k.himmel === "wolke" : true)).length} von ${n} Kameras${ueberNebel ? ` ab ${runde50(ab)} m` : ""}`;
  return { klasse: kl, ueberNebel, anzahl: n, text: `${wo}: ${textKl} (${zahl}).` };
}

// ── Ampel und Flug-Fazit ──────────────────────────────────────────────────
export function ampelJetzt(r: RegionDef, klasse: Klasse, og: { von: number | null; bis: number | null } | null): Ampel {
  if (klasse === "unklar") return "unbekannt";
  if (klasse === "frei") return "gruen";
  if (klasse === "decke") return "gelb";
  // Nebel: Obergrenze gegen tiefste Startplätze
  // Liegt die Obergrenze zwischen zwei Pegeln, zählt die Mitte (die Nebelobergrenze ist selten genau am oberen Pegel)
  const oben = og == null ? null : og.bis != null ? ((og.von ?? r.tal) + og.bis) / 2 : og.von;
  if (oben == null) return "rot";
  if (oben >= r.startMin - 150) return "rot";
  return "orange";
}

export function fluege(r: RegionDef, jetzt: RegionErgebnis["jetzt"], ampel: Ampel, nacht: Zeitfenster | null, morgen: Zeitfenster | null, aufl: string | null, himmel: HimmelUrteil | null = null): string[] {
  const s: string[] = [];
  const m = (h: number) => `${runde50(h)} m`;
  if (ampel === "gruen") s.push("Aktuell kein Nebel in der Region – Start und Landung nach Wetterlage.");
  else if (ampel === "gelb") s.push("Hochnebel oder Dunst: Sicht und Thermik eingeschränkt, Sonne am Boden unsicher.");
  else if (ampel === "orange") {
    const o = jetzt.obergrenze;
    const og = o == null ? null : o.von != null && o.bis != null ? `zwischen ${m(o.von)} und ${m(o.bis)}` : o.bis != null ? `unter ${m(o.bis)}` : o.von != null ? `über ${m(o.von)}` : null;
    s.push(`Nebelobergrenze ${og ?? "unter den Startplätzen"} – Starts ab ca. ${m(r.startMin)} liegen darüber, die Landeplätze im Tal aber im Nebel. Landung nur auf bekannten Plätzen oberhalb der Nebelgrenze.`);
  } else if (ampel === "rot") s.push(`Nebel reicht bis in die Startplatzhöhe (ab ca. ${m(r.startMin)}) oder die Obergrenze ist unbekannt – derzeit nicht fliegbar.`);
  else s.push("Keine sichere Aussage – zu wenige Webcams und Stationen mit verwertbaren Daten.");
  if (himmel && himmel.klasse !== "unklar") {
    const nebelLage = jetzt.klasse === "nebel" || jetzt.klasse === "decke";
    if (himmel.klasse === "blau") s.push(nebelLage && himmel.ueberNebel ? "Darüber blauer Himmel: oberhalb des Nebels ist Sonne zu erwarten." : "Blauer Himmel auf den Kamerabildern.");
    else if (himmel.klasse === "bedeckt") s.push(nebelLage && himmel.ueberNebel ? "Auch oberhalb des Nebels bedeckt (Wolken oder Nebeldecke) – kaum Sonne." : "Bedeckter Himmel auf den Kamerabildern.");
    else s.push("Himmel teils bewölkt – Sonne wechselhaft.");
  }
  if (nacht && nacht.ampel !== "gruen") s.push(`${nacht.titel}: ${nacht.text}`);
  if (morgen) {
    if (morgen.ampel === "gruen") s.push(`${morgen.titel}: kein Nebel erwartet.`);
    else s.push(`${morgen.titel}: ${morgen.text}${aufl ? ` ${aufl}.` : ""}`);
  }
  s.push("Entscheid vor Ort beim Piloten – die Auswertung ist eine Orientierungshilfe.");
  return s;
}

// ── Gesamtauswertung ──────────────────────────────────────────────────────
export function werteAus(e: Eingabe): RegionErgebnis[] {
  const ergebnisse: RegionErgebnis[] = [];
  const text = e.lage?.nord ? textFakten(e.lage.nord.abschnitte.flatMap((a) => a.absaetze)).nebelObergrenze : null;
  let sondierungOG: [number, number] | null = null;
  if (e.lage?.sondierung) {
    const schichten = feuchteSchichten(e.lage.sondierung.stufen, 2).filter((s) => s.vonH < 900 && s.bisH - s.vonH >= 100);
    if (schichten.length) {
      const s = schichten.sort((a, b) => b.bisH - b.vonH - (a.bisH - a.vonH))[0];
      sondierungOG = [Math.round(s.bisH - 100), Math.round(s.bisH + 100)];
    }
  }
  const jetztKey = zeitKey(e.jetztMs);
  const heute = datumAusZeit(jetztKey);
  const stundeJetzt = stundeAusZeit(jetztKey);

  for (const r of REGIONEN) {
    const kameras = e.kameras.filter((k) => kameraHoehen.get(k.id)?.regionen.includes(r.id));
    let belege: Beleg[] = kameras.map(kameraBeleg);
    for (const s of stationenInRegion(e.stationen, r, e.jetztMs)) {
      const b = stationBeleg(s);
      if (b) belege.push(b);
    }
    const mod = e.modell?.[r.id] ?? null;
    const stundeNow = mod?.find((h) => h.zeit.slice(0, 13) === jetztKey.slice(0, 13)) ?? null;
    const modellJetzt: Nebelstufe | null = stundeNow ? nebelStufe(stundeNow) : null;
    belege = pruefeNebelmeer(belege, modellJetzt).sort((a, b) => (a.hoehe ?? 0) - (b.hoehe ?? 0));
    if (stundeNow) {
      belege.push({ typ: "modell", name: "Modell (Open-Meteo)", hoehe: null, urteil: modellJetzt === 2 ? "nebel" : modellJetzt === 1 ? "dunst" : "frei", text: modellJetzt === 2 ? "Modell: Nebel (Sicht < 1 km oder Sättigung)" : modellJetzt === 1 ? "Modell: Nebelgefahr" : "Modell: kein Nebel" });
    }
    if (text) belege.push({ typ: "text", name: "MeteoSchweiz Prognose", hoehe: null, urteil: "nebel", text: `Nebel-Obergrenze ${text[0]}${text[1] !== text[0] ? ` bis ${text[1]}` : ""} m (Nordschweiz)` });
    const sondBeleg = sondierungOG ? (belege.push({ typ: "sondierung", name: "Payerne-Sondierung", hoehe: null, urteil: "nebel", text: `gesättigte Schicht bis ca. ${runde50((sondierungOG[0] + sondierungOG[1]) / 2)} m` }), true) : false;
    void sondBeleg;

    const pegel = belege.filter((b) => b.typ === "kamera" || b.typ === "station");
    const j = jetztUrteil(r, pegel, modellJetzt, text, sondierungOG);
    const ampelJ = ampelJetzt(r, j.klasse, j.obergrenze);
    const himmel = himmelRegion(kameras, j.klasse, j.obergrenze);

    // Nacht und Morgen
    let nacht: Zeitfenster | null = null;
    let morgen: Zeitfenster | null = null;
    let aufl: string | null = null;
    let progOG: RegionErgebnis["prognoseObergrenze"] = null;
    if (mod) {
      const morgenTag = stundeJetzt < 8 ? heute : plusTage(heute, 1);
      const nachtStart = stundeJetzt < 8 ? `${plusTage(heute, -1)}T20:00` : `${heute}T20:00`;
      const nachtEnde = `${morgenTag}T08:00`;
      const ab = jetztKey.slice(0, 13) > nachtStart.slice(0, 13) ? jetztKey.slice(0, 13) : nachtStart.slice(0, 13);
      const nachtStunden = mod.filter((h) => h.zeit.slice(0, 13) >= ab && h.zeit.slice(0, 13) < nachtEnde.slice(0, 13));
      const morgenStunden = mod.filter((h) => datumAusZeit(h.zeit) === morgenTag && stundeAusZeit(h.zeit) >= 8 && stundeAusZeit(h.zeit) <= 14);
      const spaet = mod.filter((h) => datumAusZeit(h.zeit) === morgenTag && stundeAusZeit(h.zeit) >= 6 && stundeAusZeit(h.zeit) <= 15);
      nacht = fenster(stundeJetzt < 8 ? "Rest der Nacht" : "Heute Nacht", nachtStunden);
      morgen = fenster(stundeJetzt < 8 ? "Heute Vormittag" : "Morgen früh", morgenStunden);
      aufl = aufloesung(spaet);
      const refStunde = mod.find((h) => h.zeit === `${morgenTag}T07:00`) ?? mod.find((h) => h.zeit === `${morgenTag}T06:00`);
      const og = refStunde && nebelStufe(refStunde) >= 1 ? modellObergrenze(refStunde, r.tal) : null;
      if (og) progOG = { von: og.von, bis: og.bis, quelle: "Modell (925/850 hPa)" };
      else if (text) progOG = { von: text[0], bis: text[1], quelle: "MeteoSchweiz Prognose" };
    }
    const ampelM = [nacht?.ampel, morgen?.ampel].filter((a): a is Ampel => !!a).reduce<Ampel>((a, b) => schlimmer(a, b), "gruen");
    ergebnisse.push({
      id: r.id,
      name: r.name,
      lat: r.lat,
      lng: r.lng,
      tal: r.tal,
      startMin: r.startMin,
      radiusKm: r.radiusKm,
      ampelJetzt: ampelJ,
      jetzt: { klasse: j.klasse, titel: j.titel, obergrenze: j.obergrenze, text: j.text },
      himmel,
      belege,
      nacht,
      morgen,
      aufloesung: aufl,
      prognoseObergrenze: progOG,
      ampelMorgen: mod ? ampelM : "unbekannt",
      flug: fluege(r, { klasse: j.klasse, titel: j.titel, obergrenze: j.obergrenze, text: j.text }, ampelJ, nacht, morgen, aufl, himmel),
    });
  }
  return ergebnisse;
}

