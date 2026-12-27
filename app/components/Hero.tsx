"use client";
// Kopfbereich der Startseite: Drohnenvideo als Hintergrund (stumm, Schleife), sonst erzeugte Wolken-/Wind-Animation.
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { HERO } from "../lib/seite";
import type { EigenesVideo } from "../lib/heroVideo";
import { useT } from "../lib/i18n/client";
import { useMedia } from "../lib/useMedia";
import HimmelAnimation from "./HimmelAnimation";
import Schriftzug from "./Schriftzug";

export default function Hero({ eigenes = null }: { eigenes?: EigenesVideo | null }) {
  const { t } = useT();
  const wenigBewegung = useMedia("(prefers-reduced-motion: reduce)");
  const handy = useMedia("(max-width: 700px)");
  const gemountet = useMedia("(min-width: 0px)"); // auf dem Server false, im Browser true
  const [fehlerListe, setFehlerListe] = useState<number[]>([]); // Videos, die nicht abspielbar sind
  const [pausiert, setPausiert] = useState(false);
  const [start] = useState(() => Math.random()); // nur für Modus «zufall»
  const [schritt, setSchritt] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  // Eigenes Video aus dem Admin; lässt es sich nicht abspielen, gelten die Videos aus lib/seite.ts
  const [eigenesKaputt, setEigenesKaputt] = useState(false);
  const eigen = eigenes && !eigenesKaputt ? eigenes : null;
  const konf = eigen ? { videos: [eigen], modus: "reihenfolge" as const, poster: eigen.poster } : HERO;
  // Scheitert das Laden schon bevor die Seite reagiert, kommt kein onError mehr an: nach dem Start nachsehen
  useEffect(() => {
    const v = videoRef.current;
    if (!eigenes || !v) return;
    const pruefen = () => { if (v.error || v.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) setEigenesKaputt(true); };
    const id = setTimeout(pruefen, 1500);
    return () => clearTimeout(id);
  }, [eigenes]);

  const n = konf.videos.length;
  const zufall = konf.modus === "zufall" && n > 1;
  // Reihenfolge der Wiedergabe: fest oder (nach dem Laden im Browser) gemischt ab Zufallsstart.
  const folge = useMemo(() => {
    const idx = Array.from({ length: n }, (_, i) => i);
    if (!zufall) return idx;
    // deterministisches Mischen anhand der Zufallszahl «start»
    let z = Math.floor(start * 2 ** 31) || 1;
    const rnd = () => ((z = (z * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    return idx;
  }, [n, zufall, start]);

  const brauchbar = folge.filter((i) => !fehlerListe.includes(i));
  const aktuell = brauchbar.length ? brauchbar[schritt % brauchbar.length] : -1;
  const naechster = brauchbar.length > 1 ? brauchbar[(schritt + 1) % brauchbar.length] : -1;
  const waehle = (i: number) => (i < 0 ? null : handy && konf.videos[i].mobil ? konf.videos[i].mobil! : konf.videos[i].gross);
  const quelle = waehle(aktuell);
  const vorlauf = waehle(naechster);
  // im Zufallsmodus erst im Browser starten, damit Server und Browser dasselbe darstellen
  const zeigeVideo = !!quelle && !wenigBewegung && (!zufall || gemountet);

  const umschalten = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().then(() => setPausiert(false)).catch(() => {});
    } else {
      v.pause();
      setPausiert(true);
    }
  };

  return (
    <section aria-label="VikingFly" style={{ position: "relative", minHeight: "min(100svh, 880px)", height: "100svh", maxHeight: 880, overflow: "hidden", background: "#0a1424", display: "grid", placeItems: "center" }}>
      {zeigeVideo ? (
        <>
          <video
            ref={videoRef}
            key={quelle}
            src={quelle ?? undefined}
            poster={konf.poster ?? undefined}
            autoPlay
            muted
            loop={brauchbar.length <= 1}
            playsInline
            preload="auto"
            onEnded={() => setSchritt((s) => s + 1)}
            onError={() => (eigen ? setEigenesKaputt(true) : setFehlerListe((l) => (l.includes(aktuell) ? l : [...l, aktuell])))}
            aria-hidden="true"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
          />
          {vorlauf && <link rel="preload" as="video" href={vorlauf} />}
        </>
      ) : wenigBewegung && konf.poster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={konf.poster} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        <HimmelAnimation ruhig={wenigBewegung} />
      )}

      {/* Abdunklung für gut lesbare Schrift */}
      <div aria-hidden="true" style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(6,14,27,0.55) 0%, rgba(6,14,27,0.15) 38%, rgba(6,14,27,0.35) 70%, #0a1424 100%)" }} />

      <div style={{ position: "relative", zIndex: 2, textAlign: "center", padding: "90px 20px 70px", maxWidth: 900 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/vikingfly-logo.webp" alt={t("hero.logoAlt")} width={132} height={132} style={{ width: "clamp(96px, 16vw, 132px)", height: "auto", borderRadius: "50%", boxShadow: "0 10px 40px rgba(0,0,0,0.5)", marginBottom: 18, display: "block", marginInline: "auto" }} />
        <h1 style={{ margin: 0, fontSize: "clamp(42px, 9vw, 84px)", lineHeight: 1.02, fontWeight: 900, letterSpacing: 1, color: "#fff", textShadow: "0 3px 24px rgba(0,0,0,0.55)" }}><Schriftzug /></h1>
        <p style={{ margin: "26px auto 30px", maxWidth: 640, fontSize: "clamp(17px, 3.2vw, 24px)", lineHeight: 1.4, color: "#f2f7fd", fontStyle: "italic", textShadow: "0 2px 14px rgba(0,0,0,0.65)" }}>{t("tagline")}</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
          <Link className="vf-knopf" href="/hikeandfly">{t("hero.hikeandfly")}</Link>
          <Link className="vf-knopf vf-knopf-hell" href="/island">{t("hero.island")}</Link>
          <Link className="vf-knopf vf-knopf-hell" href="/meteo">{t("hero.meteo")}</Link>
        </div>
      </div>

      <a href="#inhalt" aria-label={t("hero.scroll")} style={{ position: "absolute", bottom: 18, left: "50%", transform: "translateX(-50%)", zIndex: 2, color: "#fff", textDecoration: "none", fontSize: 26, opacity: 0.85 }}>⌄</a>

      {zeigeVideo && (
        <button
          type="button"
          onClick={umschalten}
          aria-label={pausiert ? t("hero.videoAbspielen") : t("hero.videoPausieren")}
          style={{ position: "absolute", right: 16, bottom: 16, zIndex: 3, background: "rgba(0,0,0,0.45)", color: "#fff", border: "1px solid rgba(255,255,255,0.4)", borderRadius: 999, padding: "6px 12px", fontSize: 12, cursor: "pointer" }}
        >
          {pausiert ? t("hero.videoKnopfPlay") : t("hero.videoKnopfPause")}
        </button>
      )}
    </section>
  );
}
