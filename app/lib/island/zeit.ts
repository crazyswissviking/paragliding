// Zwischenwerte zwischen zwei Prognosestunden (Abspielen in 10-Minuten-Schritten), Sonnenstand und Mondphase.
export const SCHRITTE_PRO_STUNDE = 6;

/** Stundenindex auf ganze 10 Minuten runden */
export const aufSchritt = (t: number) => Math.round(t * SCHRITTE_PRO_STUNDE) / SCHRITTE_PRO_STUNDE;

/** Zeitpunkt "YYYY-MM-DDTHH:MM" (UTC) zu einem gebrochenen Stundenindex */
export function zeitBei(zeiten: string[], t: number): string {
  const i = Math.max(0, Math.min(zeiten.length - 1, Math.floor(t + 1e-6)));
  const basis = zeiten[i];
  if (!basis) return "";
  const minuten = Math.max(0, Math.round((t - i) * 60));
  return new Date(Date.parse(`${basis.slice(0, 16)}Z`) + minuten * 60_000).toISOString().slice(0, 16);
}

/** Gebrochener Stundenindex zu einem Zeitpunkt, oder -1 wenn ausserhalb der Reihe */
export function indexBei(zeiten: string[], zeit: string): number {
  const i = zeiten.indexOf(`${zeit.slice(0, 13)}:00`);
  if (i < 0) return -1;
  return i + (i < zeiten.length - 1 ? Number(zeit.slice(14, 16) || 0) / 60 : 0);
}

/** Wert zum gebrochenen Index; fehlt ein Nachbar, gilt der andere */
export function wertBei(a: (number | null)[], t: number): number | null {
  const i = Math.floor(t + 1e-6), f = Math.max(0, t - i);
  const x = a[i] ?? null, y = f > 1e-6 ? (a[i + 1] ?? null) : x;
  if (x == null || y == null) return x ?? y;
  return x + (y - x) * f;
}

/** Windrichtung zum gebrochenen Index, über den kürzeren Weg (350° → 10° läuft über Norden) */
export function richtungBei(a: (number | null)[], t: number): number | null {
  const i = Math.floor(t + 1e-6), f = Math.max(0, t - i);
  const x = a[i] ?? null, y = f > 1e-6 ? (a[i + 1] ?? null) : x;
  if (x == null || y == null) return x ?? y;
  const delta = ((y - x + 540) % 360) - 180;
  return (x + delta * f + 360) % 360;
}

const rad = Math.PI / 180;

/** Höhe der Sonne über dem Horizont in Grad (auf etwa 0,1° genau) */
export function sonnenHoehe(ms: number, lat: number, lng: number): number {
  const d = ms / 86_400_000 - 10957.5; // Tage seit 1.1.2000, 12 Uhr UTC
  const g = (357.529 + 0.98560028 * d) * rad;
  const l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
  const dek = Math.asin(Math.sin(e) * Math.sin(l));
  const stern = (280.46061837 + 360.98564736629 * d + lng) * rad;
  const p = lat * rad;
  return Math.asin(Math.sin(p) * Math.sin(dek) + Math.cos(p) * Math.cos(dek) * Math.cos(stern - ra)) / rad;
}

export const istNacht = (ms: number, lat: number, lng: number) => sonnenHoehe(ms, lat, lng) < -0.833;

export type Mond = { anteil: number; zunehmend: boolean }; // beleuchteter Anteil 0…1

/** Mondphase (Näherung nach Meeus, Kapitel 48; auf etwa 1 % genau) */
export function mondPhase(ms: number): Mond {
  const T = (ms / 86_400_000 - 10957.5) / 36525;
  const D = (((297.8501921 + 445267.1114034 * T) % 360) + 360) % 360;
  const M = (357.5291092 + 35999.0502909 * T) * rad;
  const Mm = (134.9633964 + 477198.8675055 * T) * rad;
  const Dr = D * rad;
  const i = 180 - D - 6.289 * Math.sin(Mm) + 2.1 * Math.sin(M) - 1.274 * Math.sin(2 * Dr - Mm) - 0.658 * Math.sin(2 * Dr) - 0.214 * Math.sin(2 * Mm) - 0.11 * Math.sin(Dr);
  return { anteil: (1 + Math.cos(i * rad)) / 2, zunehmend: D < 180 };
}
