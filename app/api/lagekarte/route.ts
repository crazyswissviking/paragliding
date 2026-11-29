import { gueltigeVersion, karteUrl } from "../../lib/lage";
import { standardHoler } from "../../lib/messnetz/holen";

// Frontenkarte (PNG) von MeteoSchweiz: wir laden sie serverseitig und liefern sie zwischengespeichert aus,
// damit die MeteoSchweiz-Server nicht bei jedem Seitenaufruf belastet werden.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const version = gueltigeVersion(new URL(req.url).searchParams.get("v") ?? undefined);
  if (!version) return new Response("Ungueltige Version", { status: 400 });
  try {
    const res = await standardHoler(karteUrl(version));
    if (!res.ok) return new Response("Karte nicht verfuegbar", { status: 502 });
    const typ = res.headers.get("content-type") ?? "";
    if (!typ.startsWith("image/")) return new Response("Unerwarteter Inhalt", { status: 502 });
    return new Response(await res.arrayBuffer(), {
      headers: { "Content-Type": typ, "Cache-Control": "public, s-maxage=3600, max-age=900, stale-while-revalidate=7200" },
    });
  } catch (err) {
    console.error("Lagekarte-Fehler:", err);
    return new Response("Karte nicht verfuegbar", { status: 502 });
  }
}
