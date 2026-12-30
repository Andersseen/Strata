export const SITE_LINKS = {
  github: "https://github.com/Andersseen/Strata",
  releases: "https://github.com/Andersseen/Strata/releases",
  docs: "/docs",
  demos: "/demos",
  markdownDemo: "/demos/markdown",
  comparison: "/docs/comparison",
  gettingStarted: "/docs/getting-started",
} as const;

/** The site's menu, the same on every screen size. */
export const MENU_LINKS = [
  { label: "Docs", href: SITE_LINKS.docs },
  { label: "Demos", href: SITE_LINKS.demos },
  { label: "Comparison", href: SITE_LINKS.comparison },
  { label: "GitHub", href: SITE_LINKS.github },
] as const;
