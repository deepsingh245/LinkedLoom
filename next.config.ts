import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev server only: let ngrok tunnels load /_next/* assets (free ngrok subdomains change on every restart).
  allowedDevOrigins: ["*.ngrok-free.app"],
};

export default nextConfig;
