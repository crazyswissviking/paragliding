"use client";
// Kopfleiste: auf der Startseite durchsichtig über dem Hero-Video, sonst fest dunkel. Mobil mit Menü-Knopf.
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { NAV } from "../lib/seite";
import { useT } from "../lib/i18n/client";
import SpracheUmschalter from "./SpracheUmschalter";
import Schriftzug from "./Schriftzug";

export default function SiteNav() {
  const { t } = useT();
  const pfad = usePathname();
  const startseite = pfad === "/";
  const [gescrollt, setGescrollt] = useState(false);
  const [offen, setOffen] = useState(false);

  useEffect(() => {
    const pruefen = () => setGescrollt(window.scrollY > 40);
    const f = requestAnimationFrame(pruefen);
    window.addEventListener("scroll", pruefen, { passive: true });
    return () => {
      cancelAnimationFrame(f);
      window.removeEventListener("scroll", pruefen);
    };
  }, []);

  const durchsichtig = startseite && !gescrollt && !offen;

  return (
    <header
      style={{
        position: startseite ? "fixed" : "sticky",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 50,
        background: durchsichtig ? "linear-gradient(180deg, rgba(5,12,24,0.55), rgba(5,12,24,0))" : "rgba(8,17,32,0.94)",
        backdropFilter: durchsichtig ? "none" : "blur(10px)",
        borderBottom: durchsichtig ? "1px solid transparent" : "1px solid rgba(255,255,255,0.1)",
        transition: "background .25s ease, border-color .25s ease",
      }}
    >
      <nav aria-label={t("nav.haupt")} style={{ maxWidth: 1180, margin: "0 auto", padding: "10px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <Link href="/" onClick={() => setOffen(false)} style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "#fff" }} aria-label={t("nav.start")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/vikingfly-logo-klein.webp" alt="" width={42} height={42} style={{ borderRadius: "50%", display: "block" }} />
          <span style={{ fontWeight: 800, fontSize: 19, letterSpacing: 0.5, textShadow: "0 1px 8px rgba(0,0,0,0.5)" }}><Schriftzug /></span>
        </Link>

        <ul className="vf-nav-desktop" style={{ display: "flex", gap: 6, listStyle: "none", margin: 0, padding: 0 }}>
          {NAV.map((n) => {
            const aktiv = pfad === n.href || (pfad ?? "").startsWith(n.href + "/");
            return (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={aktiv ? "page" : undefined}
                  style={{ display: "block", padding: "8px 14px", borderRadius: 999, textDecoration: "none", fontSize: 15, fontWeight: 600, color: "#fff", background: aktiv ? "rgba(108,184,255,0.22)" : "transparent", textShadow: durchsichtig ? "0 1px 8px rgba(0,0,0,0.55)" : "none" }}
                >
                  {t(n.schluessel)}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="vf-nav-desktop" style={{ display: "flex" }}>
          <SpracheUmschalter />
        </div>

        <button
          type="button"
          className="vf-nav-knopf"
          aria-expanded={offen}
          aria-controls="vf-nav-mobil"
          aria-label={offen ? t("nav.menueSchliessen") : t("nav.menueOeffnen")}
          onClick={() => setOffen((v) => !v)}
          style={{ display: "none", background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.3)", color: "#fff", borderRadius: 10, width: 44, height: 44, fontSize: 22, cursor: "pointer" }}
        >
          {offen ? "✕" : "☰"}
        </button>
      </nav>

      {offen && (
        <ul id="vf-nav-mobil" style={{ listStyle: "none", margin: 0, padding: "4px 16px 16px", display: "flex", flexDirection: "column", gap: 4 }}>
          {NAV.map((n) => (
            <li key={n.href}>
              <Link href={n.href} onClick={() => setOffen(false)} style={{ display: "block", padding: "13px 14px", borderRadius: 12, textDecoration: "none", color: "#fff", fontSize: 17, fontWeight: 600, background: "rgba(255,255,255,0.06)" }}>
                {t(n.schluessel)}
              </Link>
            </li>
          ))}
          <li style={{ paddingTop: 8 }}>
            <SpracheUmschalter gross />
          </li>
        </ul>
      )}

      <style>{`
        @media (max-width: 760px) { .vf-nav-desktop { display: none !important; } .vf-nav-knopf { display: block !important; } }
      `}</style>
    </header>
  );
}
