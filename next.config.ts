import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Unterseiten: Die Startseite dieser Hosts zeigt direkt auf eine Wetterseite (URL bleibt unverändert).
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", has: [{ type: "host", value: "vedur.vikingfly.ch" }], destination: "/island/meteo" },
        { source: "/", has: [{ type: "host", value: "meteo.vikingfly.ch" }], destination: "/meteo" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return [
      { source: "/events", destination: "/termine", permanent: false },
      { source: "/island-abenteuer", destination: "/island", permanent: false },
    ];
  },
};

export default nextConfig;
