/**
 * The URL of every page.
 *
 * `vite.config.mts` writes one HTML file per entry, which is what makes each
 * URL load directly from a static host, and `app/pages.tsx` maps each to its page.
 */
export const ROUTES = [
  "/pipeline",
  "/runs",
  "/settings",
  "/viewer",
  "/viewer/view",
] as const;

export type RoutePath = (typeof ROUTES)[number];
