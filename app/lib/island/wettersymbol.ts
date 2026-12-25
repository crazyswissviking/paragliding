// Wettersymbol aus den Stundenwerten einer Prognose: Sonne bis Starkregen, Schnee, Eis, Gewitter, dazu eine Windstufe.
import type { TextSchluessel } from "../i18n/uebersetzen";

export type StundenWetter = {
  code: number | null; // WMO-Wettercode
  temp: number | null; // °C
  regen: number | null; // Niederschlag mm/h (Wasseräquivalent, inkl. Schnee)
  schnee: number | null; // Neuschnee cm/h
  wolken: number | null; // Bedeckung %
  wind: number | null; // m/s
  boe: number | null; // m/s
};

export type Wettersymbol = {
  emoji: string;
  text: TextSchluessel;
  stufe: 0 | 1 | 2 | 3; // Stärke des Niederschlags (Punkte unter dem Symbol)
  art: "trocken" | "regen" | "schnee" | "eis" | "gewitter";
  wind: 0 | 1 | 2; // 0 normal, 1 starker Wind, 2 Sturm
  gefahr: 0 | 1 | 2; // Rahmenfarbe: 0 keiner, 1 gelb, 2 rot
  windText: TextSchluessel | null;
};

const SCHNEE_CODES = new Set([71, 73, 75, 77, 85, 86]);
const EIS_CODES = new Set([56, 57, 66, 67]);
const REGEN_CODES = new Set([51, 53, 55, 61, 63, 65, 80, 81, 82]);

export function windStufe(wind: number | null, boe: number | null): 0 | 1 | 2 {
  const w = wind ?? 0, b = boe ?? 0;
  if (w >= 20 || b >= 30) return 2;
  if (w >= 15 || b >= 22) return 1;
  return 0;
}

export function wetterSymbol(h: StundenWetter): Wettersymbol {
  const regen = h.regen ?? 0;
  const temp = h.temp;
  const wolken = h.wolken ?? 50;
  const code = h.code ?? -1;
  const wind = windStufe(h.wind, h.boe);
  const windText: TextSchluessel | null = wind === 2 ? "wetter.sturm" : wind === 1 ? "wetter.windStark" : null;
  const nass = regen >= 0.1;

  let art: Wettersymbol["art"] = "trocken";
  if (code >= 95) art = "gewitter";
  else if (nass && (EIS_CODES.has(code) || (REGEN_CODES.has(code) && temp != null && temp <= 0.3))) art = "eis";
  else if (nass && (SCHNEE_CODES.has(code) || (temp != null && temp <= 0.5 && !REGEN_CODES.has(code)) || (h.schnee ?? 0) > 0.05)) art = "schnee";
  else if (nass || [51, 53, 55, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) art = "regen";

  const mk = (emoji: string, text: TextSchluessel, stufe: Wettersymbol["stufe"], gefahrBasis: 0 | 1 | 2): Wettersymbol => ({
    emoji, text, stufe, art, wind, windText,
    gefahr: Math.max(gefahrBasis, wind === 2 ? 2 : wind === 1 ? 1 : 0) as 0 | 1 | 2,
  });

  if (art === "gewitter") return mk("⛈️", "wetter.gewitter", 3, 2);
  if (art === "eis") return mk("🧊", "wetter.eisregen", regen >= 1 ? 2 : 1, 2);
  if (art === "schnee") {
    const cm = h.schnee != null && h.schnee > 0 ? h.schnee : regen * 1.2;
    if (cm >= 2) return mk("❄️", "wetter.schneeStark", 3, 2);
    if (cm >= 0.5) return mk("🌨️", "wetter.schnee", 2, 1);
    return mk("🌨️", "wetter.schneeLeicht", 1, 0);
  }
  if (art === "regen") {
    if (regen >= 5) return mk("🌧️", "wetter.starkregen", 3, 1);
    if (regen >= 1) return mk("🌧️", "wetter.regen", 2, 0);
    return mk("🌦️", "wetter.regenLeicht", 1, 0);
  }
  if (code === 45 || code === 48) return mk("🌫️", "wetter.nebel", 0, 0);
  if (wolken < 20) return mk("☀️", "wetter.sonnig", 0, 0);
  if (wolken < 45) return mk("🌤️", "wetter.heiter", 0, 0);
  if (wolken < 75) return mk("⛅", "wetter.wolkig", 0, 0);
  return mk("☁️", "wetter.bedeckt", 0, 0);
}
