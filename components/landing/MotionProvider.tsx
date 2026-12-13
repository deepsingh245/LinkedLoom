"use client";

import { MotionConfig } from "framer-motion";

/**
 * Respects OS/browser prefers-reduced-motion across all landing animations
 * while keeping the landing page itself a Server Component.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
