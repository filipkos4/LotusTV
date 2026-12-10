import type { NextConfig } from "next";

// Statični izvoz: cijela aplikacija je paket datoteka koji ide u iOS aplikaciju (i radi u bilo kojem pregledniku).
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
