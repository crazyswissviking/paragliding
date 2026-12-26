import localFont from "next/font/local";

const flyFont = localFont({
  src: "../fonts/kaushan-script-latin-400-normal.woff2",
  weight: "400",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["cursive"],
});

// Schriftzug «VikingFly»: «Viking» erbt die Schrift der Umgebung, «Fly» in Pinselschrift und Gletscherblau (--vf-island).
export default function Schriftzug() {
  return (
    <span style={{ whiteSpace: "nowrap" }}>
      Viking
      <span className={flyFont.className} style={{ color: "var(--vf-island)", fontSize: "1.08em", lineHeight: 1, letterSpacing: 0 }}>Fly</span>
    </span>
  );
}
