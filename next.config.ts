import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  experimental: {
    // Turbopack's persisted dev cache can keep browser tabs in a reload loop.
    turbopackFileSystemCacheForDev: false,
  },
};

export default nextConfig;
