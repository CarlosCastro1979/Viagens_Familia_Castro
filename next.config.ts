import type { NextConfig } from "next";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  trailingSlash: true,
  // The dev server treats 127.0.0.1 as a different origin from localhost and
  // then serves the page without hydrating. Allow the loopback host agents use.
  allowedDevOrigins: ["127.0.0.1"],
  ...(basePath ? { basePath } : {}),
};

export default nextConfig;
