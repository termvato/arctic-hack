import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // The demo is driven remotely through a tunnel (Vato in Finland, laptop in Luton); dev assets must load from it.
  allowedDevOrigins: ["*.trycloudflare.com", "*.lhr.life"],
  cacheComponents: true,
  partialPrefetching: true,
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
