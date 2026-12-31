/** The guide keeps the address the single Server Components page had. */
const GUIDE = "packages/server-components";

/**
 * Sections that left that page when it was split, and the page that has each one now. A server never
 * sees the part after `#`, so an old link can only be forwarded in the browser.
 */
export const MOVED_ANCHORS: Readonly<Record<string, string | undefined>> = {
  entries: `${GUIDE}-api`,
  "document-navigation": `${GUIDE}-api`,
  use: `${GUIDE}-api`,
  "request-context-experimental": `${GUIDE}-api`,
  "production-compilation-contract": `${GUIDE}-api`,
  "client-boundary-protocol": `${GUIDE}-api`,
  "server-validate-then-serialize": `${GUIDE}-api`,
  "ssr-host-markup": `${GUIDE}-api`,
  "browser-preflight-all-then-commit": `${GUIDE}-api`,
  "server-only-modules": `${GUIDE}-api`,
  "module-resolution-and-packages": `${GUIDE}-api`,
  "server-only-recipe": `${GUIDE}-api`,
  "limitations-read-these-first": `${GUIDE}-limits`,
  compatibility: `${GUIDE}-limits`,
  qualification: `${GUIDE}-limits`,
  security: `${GUIDE}-limits`,
  "experimental-restrictions": `${GUIDE}-limits`,
  troubleshooting: `${GUIDE}-troubleshooting`,
  "failure-and-recovery": `${GUIDE}-troubleshooting`,
  "opt-in-ssr-failure-contract-ssr": `${GUIDE}-troubleshooting`,
  "deployment-compatibility": `${GUIDE}-troubleshooting`,
};

/** Where an old address points now, or null when it is still right. */
export function movedUrl(pathname: string, hash: string): string | null {
  const anchor = hash.slice(1);
  if (pathname.replace(/\/$/, "") !== `/docs/${GUIDE}` || !Object.hasOwn(MOVED_ANCHORS, anchor)) {
    return null;
  }

  return `/docs/${MOVED_ANCHORS[anchor]}#${anchor}`;
}
