import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    // This folder may sit inside another repository.
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
