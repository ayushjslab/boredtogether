import type { NextConfig } from "next";
const config: NextConfig = { ...(process.env.CLOUDFLARE_BUILD === "1" ? {output:"export", trailingSlash:true} as const : {}), poweredByHeader: false, devIndicators: false, allowedDevOrigins: ["127.0.0.1"] };
export default config;
