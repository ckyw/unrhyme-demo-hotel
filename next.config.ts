import type { NextConfig } from "next";

const publicDemoScreens = [
  "/overview",
  "/performance",
  "/operations",
  "/profitability",
  "/data-health",
];
const sameOrigin = "'self'";
const unrhymeOrigin = "https://unrhyme.com https://codex-embed-dashboard.unrhyme-main.pages.dev";
const contentSecurityPolicy = (ancestors: string) => ({
  key: "Content-Security-Policy",
  value: `frame-ancestors ${ancestors}; object-src 'none'; base-uri 'self'`,
});

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          contentSecurityPolicy(sameOrigin),
        ],
      },
      // Last matching header wins. Keep this list explicit so APIs, assets,
      // and any future screens retain the default same-origin restriction.
      ...publicDemoScreens.map((source) => ({
        source,
        headers: [contentSecurityPolicy(`${sameOrigin} ${unrhymeOrigin}`)],
      })),
    ];
  },
};
export default config;
