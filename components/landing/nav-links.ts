// Home page section anchors, shared by the header (client) and footer (server).
// Rooted at "/" so they also work from the legal pages.
// "Autopilot" and "How it works" were one story, so they're one section now (/#autopilot still scrolls to it).
export const NAV_LINKS = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/#faq", label: "FAQ" },
] as const;
