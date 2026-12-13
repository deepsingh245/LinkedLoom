import type { Metadata } from "next";

// Page title for this route (the page itself is a client component, so it can't export metadata).
export const metadata: Metadata = { title: "Operations", robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
