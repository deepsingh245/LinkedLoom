import type { Metadata } from "next";
import { Inter, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { QueryProvider } from "@/components/providers/query-provider";
import { Toaster } from "@/components/ui/sonner"
import { GlobalLoader } from "@/components/shared/GlobalLoader"

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

// Public pages (home, auth) use Geist via the .brand-surface scope in globals.css.
const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  // Every route sets its own title ("Posts | LinkedLoom"), so tabs, history and screen readers can tell pages apart.
  title: { default: "LinkedLoom", template: "%s | LinkedLoom" },
  description: "Research, draft and schedule LinkedIn posts. You approve every Autopilot draft by default.",
  manifest: "/site.webmanifest",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {

  return (
    // Font variables live on <html> so the theme's --font-sans (defined at :root) can resolve them.
    <html lang="en" className={`${inter.variable} ${geist.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <body
        className={`font-sans antialiased bg-background text-foreground overflow-x-hidden`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <QueryProvider>
            {children}
            {/* Blurred modal loader during page changes (link clicks and router.push). */}
            <GlobalLoader />
          </QueryProvider>
        </ThemeProvider>

        <Toaster />
      </body>
    </html>
  );
}
