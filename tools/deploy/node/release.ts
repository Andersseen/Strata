import { resolve } from "node:path";

import {
  activateRelease,
  deploymentStatus,
  installRelease,
  rollbackRelease,
  verifyRelease,
} from "../../server-components/lib/node-deployment.ts";

/**
 * Release operations for a persistent Node deployment (docs/DEPLOYMENT-NODE.md). The same library
 * runs in `pnpm test:persistent-node`; this is the operator's entry point to it.
 *
 *   node --experimental-strip-types tools/deploy/node/release.ts install  --root /srv/app --dist dist/analog --build-id app-2026.12.01
 *   node --experimental-strip-types tools/deploy/node/release.ts activate --root /srv/app --build-id app-2026.12.01
 *   node --experimental-strip-types tools/deploy/node/release.ts rollback --root /srv/app
 *   node --experimental-strip-types tools/deploy/node/release.ts status   --root /srv/app
 *   node --experimental-strip-types tools/deploy/node/release.ts verify   --root /srv/app --build-id app-2026.12.01
 *
 * `activate` and `rollback` only switch links: restart the service afterwards
 * (`systemctl restart <app>`), because a running process keeps the code it started with.
 */

const [command, ...rest] = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const index = rest.indexOf(`--${name}`);

  return index >= 0 ? rest[index + 1] : undefined;
};
const required = (name: string): string => {
  const value = option(name);

  if (!value) {
    console.error(`missing --${name}`);
    process.exit(2);
  }
  return value;
};

try {
  const root = resolve(required("root"));
  let result: unknown;

  switch (command) {
    case "install":
      result = installRelease(root, resolve(required("dist")), required("build-id"), {
        ...(option("meta") ? { note: option("meta")! } : {}),
      });
      break;
    case "activate":
      result = activateRelease(root, required("build-id"));
      break;
    case "rollback":
      result = rollbackRelease(root);
      break;
    case "verify":
      result = verifyRelease(root, required("build-id"));
      break;
    case "status":
      result = deploymentStatus(root);
      break;
    default:
      console.error("usage: release.ts install|activate|rollback|verify|status --root <dir> [...]");
      process.exit(2);
  }
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(`release: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
