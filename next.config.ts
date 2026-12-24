import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: { root: process.cwd() },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        { key: "Content-Security-Policy", value: [
          "base-uri 'none'", "object-src 'none'", "frame-ancestors 'none'", "form-action 'self'",
          "img-src 'self' data:", "font-src 'self'",
          ...(process.env.NODE_ENV === "production" ? ["connect-src 'self'"] : []),
        ].join("; ") },
      ],
    }];
  },
};

export default nextConfig;
