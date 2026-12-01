import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Lets two builds run side by side locally (e.g. NEXT_DIST_DIR=.next-bale); Vercel uses the default.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ["@electric-sql/pglite", "exceljs"],
  // License images are private (personal data): bundled with the functions that read them, never in /public.
  outputFileTracingIncludes: { "/api/extract/**": ["./private/extract/**"], "/api/learn/meeting/**": ["./public/meeting/**"] },
  images: { remotePatterns: [{ protocol: "https", hostname: "*.public.blob.vercel-storage.com" }] },
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
