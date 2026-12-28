"use client";
import dynamic from "next/dynamic";
import type { KartenEinstellungen } from "../../lib/island/einstellungen";

const IslandKarte = dynamic(() => import("./IslandKarte"), {
  ssr: false,
  loading: () => <div style={{ height: 460, display: "grid", placeItems: "center", color: "#9db2cc", background: "#101f36", borderRadius: 18 }}>Karte wird geladen …</div>,
});

export default function IslandKarteLaden({ einstellungen }: { einstellungen: KartenEinstellungen }) {
  return <IslandKarte einstellungen={einstellungen} />;
}
