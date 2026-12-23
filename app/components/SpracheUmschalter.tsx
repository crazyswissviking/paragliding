"use client";
// Sprachumschalter (DE / EN / IS). Die Wahl wird ein Jahr lang im Browser gespeichert.
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useT } from "../lib/i18n/client";
import { COOKIE, SPRACHEN, SPRACHNAMEN, type Sprache } from "../lib/i18n/sprachen";

function merken(sprache: Sprache) {
  document.cookie = `${COOKIE}=${sprache}; path=/; max-age=31536000; samesite=lax`;
}

export default function SpracheUmschalter({ gross = false }: { gross?: boolean }) {
  const { sprache, t } = useT();
  const router = useRouter();
  const [, start] = useTransition();

  function waehlen(neu: Sprache) {
    if (neu === sprache) return;
    merken(neu);
    start(() => router.refresh());
  }

  return (
    <div role="group" aria-label={t("sprache.label")} style={{ display: "inline-flex", gap: 2, background: "rgba(255,255,255,0.1)", borderRadius: 999, padding: 3 }}>
      {SPRACHEN.map((code) => {
        const aktiv = code === sprache;
        return (
          <button
            key={code}
            type="button"
            lang={code}
            title={SPRACHNAMEN[code]}
            aria-label={SPRACHNAMEN[code]}
            aria-pressed={aktiv}
            onClick={() => waehlen(code)}
            style={{ border: "none", cursor: aktiv ? "default" : "pointer", borderRadius: 999, padding: gross ? "9px 16px" : "5px 10px", fontSize: gross ? 15 : 12, fontWeight: 700, letterSpacing: 0.5, color: aktiv ? "#0a1424" : "#fff", background: aktiv ? "#e3a72f" : "transparent" }}
          >
            {code.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
