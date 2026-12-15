import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Content Security Policy. Lists only what the app loads: Firebase (Auth, Firestore, Functions, Storage),
 * LinkedIn and Google profile pictures, and the local emulators in development.
 * 'unsafe-inline' scripts are needed by Next's inline bootstrap without per-request nonces (which would make
 * every page dynamic); everything else is locked down. Check the browser console for violations after changes.
 */
function contentSecurityPolicy(): string {
  const dev = isDev ? ["http://127.0.0.1:*", "http://localhost:*", "ws://127.0.0.1:*", "ws://localhost:*"] : [];
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // apis.google.com serves the gapi loader that Firebase Auth uses for Google sign-in (popup).
    "script-src": ["'self'", "'unsafe-inline'", "https://apis.google.com", ...(isDev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", "https://firebasestorage.googleapis.com", "https://storage.googleapis.com", "https://*.licdn.com", "https://*.googleusercontent.com", ...dev],
    "font-src": ["'self'", "data:"],
    "media-src": ["'self'", "blob:"],
    "connect-src": [
      "'self'",
      "https://*.googleapis.com",
      "https://*.cloudfunctions.net",
      "https://*.run.app",
      "https://*.firebaseio.com",
      "wss://*.firebaseio.com",
      "https://*.firebaseapp.com",
      ...dev,
    ],
    // Firebase Auth runs a hidden iframe from the auth domain (popup sign-in, token refresh).
    "frame-src": ["'self'", "https://*.firebaseapp.com", "https://accounts.google.com", ...(isDev ? ["http://127.0.0.1:*", "http://localhost:*"] : [])],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`).join("; ");
}

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy() },
  // HTTPS only for two years (browsers ignore this over plain http, e.g. localhost).
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  // Older browsers that don't read frame-ancestors.
  { key: "X-Frame-Options", value: "DENY" },
];

const nextConfig: NextConfig = {
  // Dev server only: let ngrok tunnels load /_next/* assets (free ngrok subdomains change on every restart).
  allowedDevOrigins: ["*.ngrok-free.app"],
  // The Next.js dev badge never ships in production builds. NEXT_PUBLIC_HIDE_DEV_TOOLS=true also hides it
  // (and the query devtools) on a dev server that other people open, e.g. through the ngrok tunnel above.
  ...(process.env.NEXT_PUBLIC_HIDE_DEV_TOOLS === "true" ? { devIndicators: false as const } : {}),
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
