// Zweite Meinung im Stations-Fenster: Wind aus dem Modell ICON des Deutschen Wetterdienstes (über Open-Meteo), erst beim Antippen geholt.
import { indexBei, richtungBei, wertBei } from "../../lib/island/zeit";

type Antwort = { hourly?: { time?: string[]; wind_speed_10m?: (number | null)[]; wind_direction_10m?: (number | null)[]; wind_gusts_10m?: (number | null)[] } };

export function iconZeile(lat: number, lng: number, zeit: string, beschreiben: (wind: number, boe: number | null, richtung: number | null) => string): HTMLElement {
  const e = document.createElement("div");
  e.style.cssText = "margin-top:4px;padding:3px 8px;border-radius:8px;background:#eef4fb;font-size:12px";
  const zeigen = (wert: string) => {
    const k = document.createElement("strong");
    k.textContent = "DWD ICON: ";
    e.replaceChildren(k, wert);
  };
  zeigen("…");
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&models=icon_seamless&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=ms&forecast_days=2&timezone=GMT`;
  fetch(url)
    .then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json() as Promise<Antwort>; })
    .then((d) => {
      const h = d.hourly, t = h?.time ? indexBei(h.time, zeit) : -1;
      const w = t < 0 ? null : wertBei(h?.wind_speed_10m ?? [], t);
      if (w == null) return zeigen("–");
      zeigen(beschreiben(w, wertBei(h?.wind_gusts_10m ?? [], t), richtungBei(h?.wind_direction_10m ?? [], t)));
    })
    .catch(() => zeigen("–"));
  return e;
}
