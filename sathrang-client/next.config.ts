import type { NextConfig } from "next";

const apiOrigin = process.env.API_ORIGIN ?? "http://localhost:4000";
// Where product images are served from (the S3 bucket or its CDN). Without it
// next/image refuses every remote image.
const imageHostname = process.env.IMAGE_HOSTNAME;

const nextConfig: NextConfig = {
  // The browser calls /api/v1 on this site, so the refresh cookie is first-party.
  async rewrites() {
    return [{ source: "/api/v1/:path*", destination: `${apiOrigin}/api/v1/:path*` }];
  },
  // The reset link carries a secret in its address. A page that sends nothing in `Referer`
  // cannot leak it to another site through a link or an image.
  async headers() {
    return [{ source: "/reset-password", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] }];
  },
  images: {
    remotePatterns: imageHostname ? [{ protocol: "https", hostname: imageHostname }] : [],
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
