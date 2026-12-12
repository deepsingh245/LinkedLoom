import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev server only: let ngrok tunnels load /_next/* assets (free ngrok subdomains change on every restart).
  allowedDevOrigins: ["*.ngrok-free.app"],
  // The Next.js dev badge never ships in production builds. NEXT_PUBLIC_HIDE_DEV_TOOLS=true also hides it
  // (and the query devtools) on a dev server that other people open, e.g. through the ngrok tunnel above.
  ...(process.env.NEXT_PUBLIC_HIDE_DEV_TOOLS === "true" ? { devIndicators: false as const } : {}),
};

export default nextConfig;
