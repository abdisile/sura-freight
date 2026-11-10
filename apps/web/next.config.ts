import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Self-contained Node server for Docker on Ethiopian hosting (D-57). Vercel ignores this.
  output: "standalone",
  // The shared workspace package ships TypeScript source.
  transpilePackages: ["@freight/shared"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
