import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Allow LAN access in development
  allowedDevOrigins: ['192.168.1.70', 'localhost'],
  async headers() {
    return [
      {
        // Only aggressively cache binary/static assets, not HTML/JS/CSS
        source: '/game/a/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
    ];
  },
};

export default nextConfig;