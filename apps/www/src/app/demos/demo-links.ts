/** The demonstration area, in the order its index and its page navigation list it. */
export const DEMO_LINKS = [
  {
    id: "controllers",
    path: "/demos/controllers",
    title: "Controllers playground",
    summary:
      "Send real requests to Strata controllers on this server: validation, guards, a bounded mutation and the request lifecycle.",
  },
  {
    id: "server-components",
    path: "/demos/server-components",
    title: "Server Components showcase",
    summary:
      "Server-rendered content with several independent client islands, and the DOM nodes hydration kept.",
  },
  {
    id: "security",
    path: "/demos/security",
    title: "Server-only graph",
    summary:
      "What the server-only assertion promises, and the build diagnostic an illegal browser import receives.",
  },
  {
    id: "recovery",
    path: "/demos/recovery",
    title: "SSR and recovery",
    summary:
      "A recorded run of a controlled fixture: a render failure, the generic response, recovery and a hydration mismatch.",
  },
  {
    id: "performance",
    path: "/demos/performance",
    title: "Measured cost",
    summary:
      "The same application as native Analog, with controllers, with Server Components and with both, measured on one machine.",
  },
] as const;

export type DemoId = (typeof DEMO_LINKS)[number]["id"];
