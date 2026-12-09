import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Only the Docker build needs the self-contained server; `next start` warns when this is set.
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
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
