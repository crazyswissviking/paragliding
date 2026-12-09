import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: "/events", destination: "/termine", permanent: false },
      { source: "/island-abenteuer", destination: "/island", permanent: false },
    ];
  },
};

export default nextConfig;
