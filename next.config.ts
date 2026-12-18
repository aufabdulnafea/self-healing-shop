import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // GitHub Pages: static files only. cacheComponents/partialPrefetching are unsupported with export.
  output: "export",
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  images: { unoptimized: true },
  // Public source maps let the fixer map minified browser stacks back to app/ files.
  productionBrowserSourceMaps: true,
};

export default nextConfig;
