// Auswertung der Payerne-Sondierung (Inversion, Nebelschicht, Nullgradgrenze, Wind, Thermik) und
// Aufbereitung der MeteoSchweiz-Texte für «Was wir sehen».
import type { LageDaten, Stufe, Textprodukt, Zahl } from "./typen";

export type Punkt = { icon: string; titel: string; text: string };

const RICHTUNGEN = ["Nord", "Nordnordost", "Nordost", "Ostnordost", "Ost", "Ostsüdost", "Südost", "Südsüdost", "Süd", "Südsüdwest", "Südwest", "Westsüdwest", "West", "Westnordwest", "Nordwest", "Nordnordwest"];
export const richtungWort = (g: number) => RICHTUNGEN[Math.round((((g % 360) + 360) % 360) / 22.5) % 16];
export const KMH_PRO_KNOTEN = 1.852;
const TROCKENADIABATE = 0.0098; // K pro m

const fmtGrad = (v: number) => `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)} °C`;
const rundeM = (h: number) => Math.round(h / 10) * 10;

// ── Hilfen ────────────────────────────────────────────────────────────────
// Stufen mit Temperatur, nach Höhe aufsteigend, ohne doppelte Höhen
export function nachHoehe(stufen: Stufe[]): Stufe[] {
  const s = stufen.filter((x) => x.t != null).sort((a, b) => a.h - b.h || b.p - a.p);
  return s.filter((x, i) => i === 0 || x.h > s[i - 1].h);
}

export function interpH(stufen: Stufe[], h: number, feld: "t" | "td"): Zahl {
  const s = nachHoehe(stufen).filter((x) => x[feld] != null);
  if (s.length < 2 || h < s[0].h || h > s[s.length - 1].h) return null;
  for (let i = 1; i < s.length; i++) {
    if (h <= s[i].h) {
      const a = s[i - 1];
      const b = s[i];
      const f = (h - a.h) / (b.h - a.h);
      return (a[feld] as number) + f * ((b[feld] as number) - (a[feld] as number));
    }
  }
  return null;
}

export function druckBei(stufen: Stufe[], h: number): Zahl {
  const s = nachHoehe(stufen);
  if (s.length < 2 || h < s[0].h || h > s[s.length - 1].h) return null;
  for (let i = 1; i < s.length; i++) {
    if (h <= s[i].h) {
      const a = s[i - 1];
      const b = s[i];
      const f = (h - a.h) / (b.h - a.h);
      return Math.exp(Math.log(a.p) + f * (Math.log(b.p) - Math.log(a.p)));
    }
  }
  return null;
}

export type StandardStufe = { p: number; h: number; t: number; td: Zahl; wind: { dir: number; kmh: number } | null };

export function standardStufe(stufen: Stufe[], p: number): StandardStufe | null {
  const s = stufen.filter((x) => x.t != null).sort((a, b) => b.p - a.p);
  for (let i = 1; i < s.length; i++) {
    if (p >= s[i].p && p <= s[i - 1].p) {
      const a = s[i - 1];
      const b = s[i];
      const f = a.p === b.p ? 0 : (Math.log(a.p) - Math.log(p)) / (Math.log(a.p) - Math.log(b.p));
      const lin = (x: number, y: number) => x + f * (y - x);
      const td = a.td != null && b.td != null ? lin(a.td, b.td) : null;
      const mitWind = stufen.filter((x) => x.dir != null && x.kt != null && Math.abs(x.p - p) <= 30).sort((u, v) => Math.abs(u.p - p) - Math.abs(v.p - p))[0];
      return {
        p,
        h: lin(a.h, b.h),
        t: lin(a.t as number, b.t as number),
        td,
        wind: mitWind ? { dir: mitWind.dir as number, kmh: (mitWind.kt as number) * KMH_PRO_KNOTEN } : null,
      };
    }
  }
  return null;
}

// ── Inversionen ───────────────────────────────────────────────────────────
export type Inversion = { basisH: number; obenH: number; basisT: number; obenT: number; dT: number; bodennah: boolean };

export function inversionen(stufen: Stufe[], mindestDT = 1): Inversion[] {
  const s = nachHoehe(stufen);
  const out: Inversion[] = [];
  let i = 0;
  while (i < s.length - 1) {
    const t0 = s[i].t as number;
    if ((s[i + 1].t as number) <= t0) {
      i++;
      continue;
    }
    // Basis = Punkt i; Oberkante = wärmster Punkt, bevor die Temperatur wieder unter die Basis fällt (oder um > 3 K vom Maximum abfällt)
    let top = i;
    let maxT = t0;
    let j = i + 1;
    while (j < s.length && (s[j].t as number) > t0) {
      const tj = s[j].t as number;
      if (tj >= maxT) {
        maxT = tj;
        top = j;
      } else if (maxT - tj > 3) break;
      j++;
    }
    const dT = maxT - t0;
    if (dT >= mindestDT && s[top].h - s[i].h >= 50) {
      out.push({ basisH: s[i].h, obenH: s[top].h, basisT: t0, obenT: maxT, dT, bodennah: i === 0 });
    }
    i = Math.max(top, i + 1);
  }
  return out;
}

// ── Feuchte (gesättigte) Schichten: Nebel / Wolken ────────────────────────
export type FeuchteSchicht = { vonH: number; bisH: number };

export function feuchteSchichten(stufen: Stufe[], maxSpreizung = 2): FeuchteSchicht[] {
  const s = nachHoehe(stufen);
  const out: FeuchteSchicht[] = [];
  let start: number | null = null;
  const schliesse = (ende: number) => {
    if (start != null && s[ende].h > s[start].h) out.push({ vonH: s[start].h, bisH: s[ende].h });
    start = null;
  };
  for (let i = 0; i < s.length; i++) {
    const feucht = s[i].td != null && (s[i].t as number) - (s[i].td as number) <= maxSpreizung && (s[i].t as number) > -25 && s[i].h < 8000;
    if (feucht) {
      if (start == null) start = i;
    } else if (start != null) {
      schliesse(i - 1);
    }
  }
  if (start != null) schliesse(s.length - 1);
  return out;
}

// ── Nullgradgrenze (jeder Durchgang durch 0 °C) ───────────────────────────
export type Nulldurchgang = { h: number; richtung: "auf" | "ab" }; // auf: darüber wärmer, ab: darüber kälter

export function nulldurchgaenge(stufen: Stufe[]): Nulldurchgang[] {
  const s = nachHoehe(stufen);
  const out: Nulldurchgang[] = [];
  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1].t as number;
    const b = s[i].t as number;
    if (a <= 0 && b > 0) out.push({ h: s[i - 1].h + ((0 - a) / (b - a)) * (s[i].h - s[i - 1].h), richtung: "auf" });
    else if (a > 0 && b <= 0) out.push({ h: s[i - 1].h + ((a - 0) / (a - b)) * (s[i].h - s[i - 1].h), richtung: "ab" });
  }
  return out;
}

// ── Thermik: bis wohin steigt ein trockenadiabatisch aufsteigendes Luftpaket? ─
export function thermikHoehe(stufen: Stufe[], tBoden: number, hBoden: number, maxH = 4500): { hoehe: number | null; start: boolean } {
  const s = nachHoehe(stufen);
  if (s.length < 2) return { hoehe: null, start: false };
  const h0 = Math.max(hBoden, s[0].h);
  let vorher = h0;
  for (let z = h0 + 20; z <= Math.min(maxH, s[s.length - 1].h); z += 20) {
    const env = interpH(stufen, z, "t");
    if (env == null) break;
    const paket = tBoden - TROCKENADIABATE * (z - hBoden);
    if (paket <= env) return { hoehe: vorher, start: vorher > h0 };
    vorher = z;
  }
  return { hoehe: null, start: true };
}

// ── Texte der Prognose: Kennzahlen herausziehen ───────────────────────────
export type Fakten = { nebelObergrenze: [number, number] | null; schneefallgrenze: [number, number] | null; temp2000: { text: string; wert: number | null } | null };

export function textFakten(absaetze: string[]): Fakten {
  const t = absaetze.join(" ");
  const bereich = (m: RegExpExecArray | null): [number, number] | null => (m ? [Number(m[1]), Number(m[2] ?? m[1])] : null);
  const nebel = bereich(/Obergrenze bei (\d+)(?: bis (\d+))? Metern/.exec(t));
  const schnee = bereich(/Schneefallgrenze (?:zwischen|bei) (\d+)(?: (?:und|bis) (\d+))? Metern/.exec(t));
  const m2 = /Temperatur auf 2000 Metern ([^.]+)\./.exec(t);
  let wert: number | null = null;
  if (m2) {
    const z = /([-−]?\d+) Grad/.exec(m2[1]);
    if (z) wert = Number(z[1].replace("−", "-"));
  }
  return { nebelObergrenze: nebel, schneefallgrenze: schnee, temp2000: m2 ? { text: m2[1].trim(), wert } : null };
}

// ── Aufbereitung für «Was wir sehen» ──────────────────────────────────────
export type Kontext = {
  ort: string; // z. B. "Thun"
  hoeheBoden: number; // m ü. M.
  tmaxHeute: number | null; // Modell-Höchsttemperatur (°C)
  nullgradModell: number | null; // Modell-Nullgradgrenze (m)
  jetztMs: number;
};

export function zeitLokal(iso: string): string {
  return new Date(iso).toLocaleString("de-CH", { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zurich" }).replace(/,?\s+/g, " ").replace(/\.$/, "");
}

const satzEnde = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);

function tagAbschnitt(p: Textprodukt | null, index: number) {
  return p?.abschnitte[index] ?? null;
}

export function lagePunkte(lage: LageDaten | null, ctx: Kontext): { vorne: Punkt[]; hinten: Punkt[] } {
  const vorne: Punkt[] = [];
  const hinten: Punkt[] = [];
  if (!lage) return { vorne, hinten };

  // 1) Grosswetterlage
  const lageText = lage.lage?.abschnitte.flatMap((a) => a.absaetze).join(" ");
  if (lageText) vorne.push({ icon: "🗺", titel: "Grosswetterlage (MeteoSchweiz)", text: lageText });

  // 2) Nordschweiz: heute (beide Absätze) + morgen (Wetter)
  const heute = tagAbschnitt(lage.nord, 0);
  const morgen = tagAbschnitt(lage.nord, 1);
  if (heute) {
    const teile = [`${heute.titel ?? "Heute"}: ${heute.absaetze.join(" ")}`];
    if (morgen) teile.push(`${morgen.titel ?? "Morgen"}: ${morgen.absaetze[0]}`);
    vorne.push({ icon: "🇨🇭", titel: "Nordschweiz (MeteoSchweiz)", text: teile.join(" ") });
  }

  // 3) Sondierung Payerne
  const s = lage.sondierung;
  if (s && s.stufen.length >= 5) {
    const stufen = s.stufen;
    const boden = nachHoehe(stufen)[0];
    const invs = inversionen(stufen).filter((i) => i.basisH < 6000);
    const feucht = feuchteSchichten(stufen).filter((f) => f.vonH < 4000);
    const nulls = nulldurchgaenge(stufen);
    const teile: string[] = [];
    if (boden) teile.push(`Am Boden (${rundeM(boden.h)} m): ${fmtGrad(boden.t as number)}${boden.td != null ? `, Taupunkt ${fmtGrad(boden.td)}` : ""}.`);
    const bodenSchicht = feucht.find((f) => f.vonH <= (boden?.h ?? 0) + 150);
    if (bodenSchicht) teile.push(`Die Luft ist von ${rundeM(bodenSchicht.vonH)} bis etwa ${rundeM(bodenSchicht.bisH)} m gesättigt – dort liegt Nebel oder Hochnebel.`);
    for (const f of feucht.filter((x) => x !== bodenSchicht).slice(0, 2)) teile.push(`Weitere feuchte Schicht (Wolken) von ${rundeM(f.vonH)} bis ${rundeM(f.bisH)} m.`);
    const stark = [...invs].sort((a, b) => b.dT - a.dT)[0];
    if (stark) {
      const wort = stark.dT >= 6 ? "Starke" : stark.dT >= 3 ? "Deutliche" : "Schwache";
      teile.push(
        `${wort} ${stark.bodennah ? "Bodeninversion" : "Inversion"} von ${rundeM(stark.basisH)} bis ${rundeM(stark.obenH)} m: die Temperatur steigt dort um ${stark.dT.toFixed(1)} °C statt zu sinken. ` +
          `Sie wirkt wie ein Deckel – darunter bleiben Kaltluft, Dunst und Nebel hängen, die Thermik endet darunter.`,
      );
    } else {
      teile.push("Keine ausgeprägte Inversion: die Luft ist durchmischt, Thermik kann (je nach Einstrahlung) hoch reichen.");
    }
    if (nulls.length === 1) teile.push(`Nullgradgrenze bei etwa ${rundeM(nulls[0].h)} m.`);
    else if (nulls.length > 1) teile.push(`Die Temperatur geht mehrfach durch 0 °C (${nulls.map((n) => `${rundeM(n.h)} m ${n.richtung === "auf" ? "aufwärts" : "abwärts"}`).join(", ")}): zwischen den Durchgängen liegt eine Schicht mit Plusgraden.`);
    else if ((boden?.t as number) > 0) teile.push("Die ganze Luftsäule ist wärmer als 0 °C.");
    const t2000 = interpH(stufen, 2000, "t");
    if (t2000 != null) teile.push(`Auf 2000 m: ${fmtGrad(t2000)}.`);
    const winde = [850, 700, 500]
      .map((p) => standardStufe(stufen, p))
      .filter((x): x is StandardStufe => !!x && !!x.wind)
      .map((x) => `${x.p} hPa (≈${rundeM(x.h)} m) ${richtungWort((x.wind as { dir: number }).dir)} ${Math.round((x.wind as { kmh: number }).kmh)} km/h`);
    if (winde.length) teile.push(`Wind aus: ${winde.join("; ")}.`);
    const s850 = standardStufe(stufen, 850);
    const s500 = standardStufe(stufen, 500);
    if (s850 && s500) {
      const d = s850.t - s500.t;
      teile.push(`Temperaturunterschied 850→500 hPa: ${d.toFixed(0)} °C (${d < 24 ? "stabile Schichtung, kaum Schauer-/Gewitterneigung" : d < 28 ? "mässig stabil" : "labil – Schauer und Gewitter möglich"}).`);
    }
    const alterH = (ctx.jetztMs - Date.parse(s.zeit)) / 3.6e6;
    const alt = alterH > 14 ? " Der Aufstieg ist älter als 14 Stunden – ein neuer folgt in Kürze." : "";
    hinten.push({
      icon: "📈",
      titel: `Luftschichtung (Sondierung Payerne, ${zeitLokal(s.zeit)} Uhr)`,
      text: `${teile.join(" ")} Payerne liegt rund 60 km westlich von ${ctx.ort} – die Verhältnisse können vor Ort abweichen.${alt}`,
    });

    // 4) Abgleich der Quellen
    const fakten = textFakten(heute?.absaetze ?? []);
    const abgl: string[] = [];
    const obereKante = bodenSchicht?.bisH ?? null;
    const invBasis = stark && stark.basisH < 4000 ? stark.basisH : null;
    if (fakten.nebelObergrenze && (obereKante != null || invBasis != null)) {
      const [a, b] = fakten.nebelObergrenze;
      const ref = obereKante ?? (invBasis as number);
      const rb = a === b ? `${a} m` : `${a}–${b} m`;
      const urteil = ref >= a - 200 && ref <= b + 200 ? "Beides passt zusammen." : ref > b ? "Die Sondierung liegt höher als die Prognose – die Obergrenze kann sich im Tagesverlauf noch ändern." : "Die Sondierung liegt tiefer als die Prognose.";
      abgl.push(`Nebel/Hochnebel: MeteoSchweiz nennt die Obergrenze bei ${rb}; die Sondierung zeigt ${obereKante != null ? `die gesättigte Schicht bis ≈${rundeM(obereKante)} m` : ""}${obereKante != null && invBasis != null ? " und " : ""}${invBasis != null ? `die Inversion ab ≈${rundeM(invBasis)} m` : ""}. ${urteil}`);
    }
    if (t2000 != null && fakten.temp2000) {
      abgl.push(`Temperatur auf 2000 m: Sondierung ${fmtGrad(t2000)}, Prognose «${fakten.temp2000.text}»${fakten.temp2000.wert != null ? ` (Differenz ${(t2000 - fakten.temp2000.wert) >= 0 ? "+" : "−"}${Math.abs(t2000 - fakten.temp2000.wert).toFixed(0)} °C)` : ""}.`);
    }
    if (ctx.nullgradModell != null && nulls.length) {
      const hoechste = nulls[nulls.length - 1];
      abgl.push(`Nullgradgrenze: Modell Ø ${rundeM(ctx.nullgradModell)} m, Sondierung ${rundeM(hoechste.h)} m.`);
    }
    if (ctx.tmaxHeute != null) {
      const th = thermikHoehe(stufen, ctx.tmaxHeute, ctx.hoeheBoden);
      if (th.hoehe == null) abgl.push(`Thermik: Erwärmt sich der Boden bei ${ctx.ort} auf ${fmtGrad(ctx.tmaxHeute)} (Modell-Höchstwert), reicht der Auftrieb laut Sondierung über 4500 m.`);
      else if (!th.start) abgl.push(`Thermik: Bei ${fmtGrad(ctx.tmaxHeute)} (Modell-Höchstwert ${ctx.ort}) kommt laut Sondierung kein Auftrieb zustande – die Luft ist zu stabil geschichtet.`);
      else abgl.push(`Thermik: Bei ${fmtGrad(ctx.tmaxHeute)} (Modell-Höchstwert ${ctx.ort}) steigt ein Luftpaket laut Sondierung bis etwa ${rundeM(th.hoehe)} m${stark && Math.abs(th.hoehe - stark.basisH) < 250 ? " – dort sitzt der Deckel der Inversion" : ""}.`);
    }
    if (bodenSchicht && ctx.hoeheBoden >= bodenSchicht.vonH - 50 && ctx.hoeheBoden <= bodenSchicht.bisH) {
      abgl.push(`${ctx.ort} (${ctx.hoeheBoden} m) liegt in der Höhe der Nebel-/Hochnebelschicht – Startplätze über ≈${rundeM(bodenSchicht.bisH + 50)} m liegen darüber, Landeplätze im Tal können im Nebel liegen.`);
    }
    if (abgl.length) hinten.push({ icon: "🔎", titel: "Abgleich Prognose · Sondierung · Modell", text: abgl.join(" ") });
  }

  // 5) Ausblick der MeteoSchweiz
  const aus = lage.ausblick?.abschnitte[0]?.absaetze[0];
  if (aus) hinten.push({ icon: "🔭", titel: `Ausblick (MeteoSchweiz${lage.ausblick?.titel ? `, ${lage.ausblick.titel.replace(/^Mögliche Entwicklung\s*/i, "").replace(/^ab\s+/i, "ab ")}` : ""})`, text: satzEnde(aus) });

  return { vorne, hinten };
}
