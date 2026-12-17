import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  poweredByHeader: false,
  async headers() {
    const priv = [
      { key: "Cache-Control", value: "private, no-store" },
      { key: "Vary", value: "Cookie" },
    ];
    return [
      { source: "/for/:slug", headers: priv },
      { source: "/admin", headers: priv },
      { source: "/api/unlock", headers: priv },
      { source: "/api/lock", headers: priv },
      { source: "/api/samples", headers: priv },
      { source: "/api/admin/:path*", headers: priv },
    ];
  },
};

export default nextConfig;
