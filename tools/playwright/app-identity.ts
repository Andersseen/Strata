/** The part of Playwright's `FullConfig` this reads; `tools/` does not depend on the runner. */
interface SuiteConfig {
  readonly projects: readonly { readonly use: { readonly baseURL?: string | undefined } }[];
}

/**
 * Global setup: refuses to run a browser suite against a server that is not the
 * application under test. A listening port proves nothing; the app's
 * `<meta name="strata-app">` does. Applies to external base URLs too.
 */
export function assertAppIdentity(app: string) {
  return async (config: SuiteConfig): Promise<void> => {
    const baseURL = config.projects[0]?.use.baseURL;

    if (!baseURL) throw new Error("[strata:e2e] the Playwright config has no baseURL.");

    const response = await fetch(new URL("/", baseURL));
    const body = await response.text();

    if (!body.includes(`<meta name="strata-app" content="${app}"`)) {
      throw new Error(
        `[strata:e2e] ${baseURL} is not the "${app}" application (HTTP ${response.status}, ` +
          `no strata-app marker). Stop the server on that address, or point the suite at the right one.`,
      );
    }
  };
}
