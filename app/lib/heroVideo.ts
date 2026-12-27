// Eigenes Hintergrundvideo der Startseite, gesetzt unter Admin → Einstellungen (Tabelle "einstellungen").
// Die Marke am Ende der Adresse unterscheidet es von alten Einträgen aus der Zeit, als die Startseite den Wert nicht benutzt hat.
export const HERO_SCHLUESSEL = "hintergrund_video_url";
export const HERO_MARKE = "#startseite";
export const HERO_MAX_MB = 40; // darüber rechnet Cloudinary (Gratis-Konto) Videos nicht mehr direkt um

export type EigenesVideo = { gross: string; mobil?: string; poster: string | null };

export function eigenesVideo(wert: string | null | undefined): EigenesVideo | null {
  if (!wert || !wert.startsWith("https://") || !wert.endsWith(HERO_MARKE)) return null;
  const url = wert.slice(0, -HERO_MARKE.length);
  if (!url.startsWith("https://res.cloudinary.com/") || !url.includes("/video/upload/")) return { gross: url, poster: null };
  // Cloudinary liefert verkleinerte Fassungen ohne Ton und ein Standbild
  const mit = (t: string) => url.replace("/video/upload/", `/video/upload/${t}/`);
  const alsMp4 = (u: string) => u.replace(/\.[a-z0-9]+$/i, ".mp4");
  return {
    gross: alsMp4(mit("c_limit,w_1920,q_auto,vc_h264,ac_none")),
    mobil: alsMp4(mit("c_limit,w_1280,q_auto,vc_h264,ac_none")),
    poster: mit("so_1,c_limit,w_1600,q_auto").replace(/\.[a-z0-9]+$/i, ".jpg"),
  };
}
