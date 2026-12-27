import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentUpgrade: false,
  },
  // The company area was called "business" until 27 Dec 2026: old links and bookmarks still open
  async redirects() {
    return [
      { source: "/businesses/:path*", destination: "/companies/:path*", permanent: true },
      { source: "/business/:path*", destination: "/company/:path*", permanent: true },
      { source: "/onboarding/business", destination: "/onboarding/company", permanent: true },
      { source: "/profile/businesses", destination: "/profile/companies", permanent: true },
    ];
  },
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
