import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server in .next/standalone (only the needed node_modules) for the Docker image.
  output: "standalone",
  // No `X-Powered-By: Next.js` on every response (bytes saved, stack not advertised).
  poweredByHeader: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "white-wheels-backend.onrender.com",
        port: "",
        pathname: "/**",
      },
    ],
  },
  turbopack: {},
};

export default nextConfig;
