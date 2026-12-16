import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// The publishable key is base64 of the Clerk Frontend API host plus "$", so it
// names the exact host for both *.clerk.accounts.dev and custom domains.
function clerkFrontendApi(): string[] {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
  const encoded = key.replace(/^pk_(test|live)_/, "");
  try {
    const host = Buffer.from(encoded, "base64").toString("utf8").replace(/\$$/, "");
    if (/^[a-z0-9.-]+$/i.test(host)) return [`https://${host}`];
  } catch {}
  return ["https://*.clerk.accounts.dev"];
}

function convexOrigins(): string[] {
  const origins = ["https://*.convex.cloud", "wss://*.convex.cloud"];
  try {
    const url = new URL(process.env.NEXT_PUBLIC_CONVEX_URL ?? "");
    origins.push(url.origin, url.origin.replace(/^http/, "ws"));
  } catch {}
  return origins;
}

const clerk = clerkFrontendApi();
const clerkProtect = "https://*.protect.clerk.com";
const cloudflareChallenge = "https://challenges.cloudflare.com";
const convex = convexOrigins();
// Tool photos are served from Convex file storage on the deployment's own origin.
const convexImages = convex.filter((origin) => origin.startsWith("http"));
const usesInsecureBackend = convex.some((origin) => origin.startsWith("http:"));

// Static policy rather than per-request nonces: cacheComponents prerenders a
// static shell for every page, and prerendered HTML cannot carry a nonce.
const csp = [
  ["default-src", "'self'"],
  [
    "script-src",
    "'self'",
    "'unsafe-inline'",
    ...(isDev ? ["'unsafe-eval'"] : []),
    ...clerk,
    clerkProtect,
    cloudflareChallenge,
  ],
  ["style-src", "'self'", "'unsafe-inline'"],
  ["img-src", "'self'", "data:", "blob:", "https://img.clerk.com", ...convexImages],
  ["font-src", "'self'"],
  [
    "connect-src",
    "'self'",
    ...clerk,
    `${clerkProtect}:*`,
    "https://clerk-telemetry.com",
    "https://*.clerk-telemetry.com",
    ...convex,
  ],
  ["frame-src", "'self'", cloudflareChallenge, clerkProtect],
  ["worker-src", "'self'", "blob:"],
  ["object-src", "'none'"],
  ["base-uri", "'self'"],
  ["form-action", "'self'"],
  ["frame-ancestors", "'none'"],
  ...(isDev || usesInsecureBackend ? [] : [["upgrade-insecure-requests"]]),
]
  .map((directive) => directive.join(" "))
  .join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  poweredByHeader: false,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
