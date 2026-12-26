import Link from "next/link";
import { NAV } from "../lib/seite";
import { holeT } from "../lib/i18n/server";
import Schriftzug from "./Schriftzug";

const ADMIN: [string, string][] = [
  ["Events", "/admin/termine"],
  ["Hike & Fly", "/admin/hikeandfly"],
  ["Blog", "/admin/blog"],
  ["News", "/admin/news"],
  ["Island", "/admin/island"],
  ["Startplätze", "/admin/startplaetze"],
  ["Dashboard", "/admin/dashboard"],
  ["Einstellungen", "/admin/einstellungen"],
  ["Upload", "/upload"],
];

export default async function SiteFooter() {
  const { t } = await holeT();
  return (
    <footer style={{ background: "#060e1b", borderTop: "1px solid rgba(255,255,255,0.1)", padding: "40px 20px 28px", color: "#9db2cc" }}>
      <div style={{ maxWidth: 1180, margin: "0 auto", display: "grid", gap: 28, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#fff", fontWeight: 800, fontSize: 18 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/vikingfly-logo-klein.webp" alt="" width={40} height={40} style={{ borderRadius: "50%" }} />
            <Schriftzug />
          </div>
          <p style={{ margin: "10px 0 0", fontSize: 14, lineHeight: 1.6, fontStyle: "italic" }}>{t("tagline")}</p>
          <div style={{ marginTop: 18 }}>
            <div style={{ fontSize: 12, letterSpacing: 2, textTransform: "uppercase", color: "#e3a72f", fontWeight: 700, marginBottom: 8 }}>{t("footer.flugschule")}</div>
            <a
              href="https://www.swissgliders.ch"
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${t("footer.flugschule")}: Swissgliders`}
              style={{ display: "inline-block", background: "#fff", borderRadius: 10, padding: "8px 14px", lineHeight: 0 }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="https://swissgliders.ch/wp-content/uploads/2026/08/sg-logo-rectangle-rgb-no-ch-transparent-small-e1746698877175-300x148.png"
                alt="Swissgliders"
                width={120}
                height={59}
                loading="lazy"
                style={{ height: 52, width: "auto" }}
              />
            </a>
          </div>
        </div>
        <nav aria-label={t("footer.seiten")}>
          <div style={{ fontSize: 12, letterSpacing: 2, textTransform: "uppercase", color: "#e3a72f", fontWeight: 700, marginBottom: 10 }}>{t("footer.entdecken")}</div>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
            {NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} style={{ color: "#c9d8ea", textDecoration: "none", fontSize: 14 }}>{t(n.schluessel)}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label={t("footer.verwaltung")}>
          <div style={{ fontSize: 12, letterSpacing: 2, textTransform: "uppercase", color: "#e3a72f", fontWeight: 700, marginBottom: 10 }}>{t("footer.verwaltung")}</div>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexWrap: "wrap", gap: "6px 14px" }}>
            {ADMIN.map(([name, href]) => (
              <li key={href}>
                <Link href={href} style={{ color: "#7f95b0", textDecoration: "none", fontSize: 12 }}>{name}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <p style={{ maxWidth: 1180, margin: "26px auto 0", fontSize: 12, color: "#62768f" }}>
        © {new Date().getFullYear()} VikingFly · {t("footer.daten")}
      </p>
    </footer>
  );
}
