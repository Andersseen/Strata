import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { compareContents } from "./lib/artifact-equivalence.ts";
import { buildInputs, inputDrift } from "./lib/build-inputs.ts";
import { createInputReader } from "./lib/input-reader.ts";
import { packPackage, readManifest, REGISTRY_PACKAGES } from "./lib/packages.ts";
import { createAuthoritativeReader } from "./lib/registry.ts";
import { plannedPublishes, releaseManifestProblems } from "./lib/release-manifest.ts";
import type { ReleaseManifest } from "./lib/release-manifest.ts";
import { readTarball, sha512 } from "./lib/tarball.ts";

/**
 * Build-input and artifact equivalence (docs/specs/006-stable-artifact-equivalence.md). Publishes
 * nothing.
 *
 *   inputs [--ref=<sha>]   build-input digest of a commit and its drift from the qualified RC
 *   reproduce              rebuild the RC publication commit in a throwaway worktree and compare it
 *                          with the tarballs npm serves
 *   record --dir=<d>       `d` holds `changeset pack` output. For a stable version, require no input
 *                          drift and content equivalence with the RC; then write release-manifest.json
 *   verify --dir=<d>       immediately before publication: the tarballs are the recorded ones
 */

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const [command, ...rest] = process.argv.slice(2);
const option = (name: string): string | undefined =>
  rest.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);

const dirs = REGISTRY_PACKAGES.map(({ dir }) => dir);
const reader = createInputReader(repoRoot);
const ledger = JSON.parse(
  readFileSync(join(repoRoot, "tools/release/rc-evidence.json"), "utf8"),
) as {
  candidate: { sha: string };
  published: {
    publishSha: string;
    packages: Record<string, { version: string; integrity: string }>;
  };
};
const git = (args: string[], cwd = repoRoot): string =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

function required(name: string): string {
  const value = option(name);

  if (!value) {
    console.error(`--${name}= is required`);
    process.exit(2);
  }

  return value;
}

function fail(title: string, problems: readonly string[]): never {
  console.error(`${title}\n- ${problems.join("\n- ")}`);
  process.exit(1);
}

/** The published RC tarball, only if it is the one the ledger qualified, with provenance. */
async function qualifiedTarball(name: string, into: string): Promise<string> {
  const expected = ledger.published.packages[name]!;
  const lookup = await createAuthoritativeReader()(name, expected.version);
  const published = lookup.status === "found" ? lookup.versions[expected.version] : undefined;

  if (!published?.dist) throw new Error(`${name}@${expected.version} is not on npm`);
  if (!published.dist.provenance) throw new Error(`${name}@${expected.version} has no provenance`);
  const response = await fetch(published.dist.tarball, { signal: AbortSignal.timeout(60_000) });

  if (!response.ok)
    throw new Error(`npm answered ${response.status} for ${published.dist.tarball}`);
  const bytes = Buffer.from(await response.arrayBuffer());

  if (sha512(bytes) !== expected.integrity) {
    throw new Error(`${name}@${expected.version}: downloaded bytes are not the qualified artifact`);
  }
  const path = join(into, `${name.replace("@", "").replace("/", "-")}-${expected.version}.tgz`);

  writeFileSync(path, bytes);

  return path;
}

async function compareWithQualified(
  tarballs: ReadonlyMap<string, string>,
  proposed: string,
): Promise<string[]> {
  const work = mkdtempSync(join(tmpdir(), "strata-qualified-"));

  try {
    const problems: string[] = [];

    // A retry after a partial publication plans only what npm does not hold yet; each planned
    // tarball is compared, and the others were compared by the run that published them.
    if (tarballs.size === 0) problems.push("there is no proposed tarball to compare");
    for (const [name, path] of tarballs) {
      problems.push(
        ...compareContents(readTarball(await qualifiedTarball(name, work)), readTarball(path), {
          name,
          qualified: ledger.published.packages[name]!.version,
          proposed,
        }),
      );
    }

    return problems;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function drift(ref: string): { digest: string; drift: string[] } {
  const proposed = buildInputs(ref, dirs, reader);

  return {
    digest: proposed.digest,
    drift: inputDrift(buildInputs(ledger.candidate.sha, dirs, reader), proposed),
  };
}

if (command === "inputs") {
  const ref = git(["rev-parse", option("ref") ?? "HEAD"]);
  const result = drift(ref);

  console.log(`build inputs of ${ref}: ${result.digest}`);
  console.log(
    result.drift.length === 0
      ? `identical to the qualified candidate ${ledger.candidate.sha}`
      : `differs from the qualified candidate ${ledger.candidate.sha} (${result.drift.length}):\n- ${result.drift.join("\n- ")}`,
  );
} else if (command === "reproduce") {
  const sha = ledger.published.publishSha;
  const root = mkdtempSync(join(tmpdir(), "strata-reproduce-"));
  const tree = join(root, "tree");
  const out = join(root, "packed");

  mkdirSync(out);
  try {
    git(["worktree", "add", "--detach", tree, sha]);
    const pnpm = (args: string[]): void => {
      execFileSync("pnpm", args, { cwd: tree, stdio: "inherit" });
    };

    pnpm(["install", "--frozen-lockfile"]);
    pnpm(["exec", "turbo", "run", "build", "--filter=./packages/*", "--force"]);
    const tarballs = new Map(
      REGISTRY_PACKAGES.map((pkg) => [pkg.name, packPackage(tree, pkg, out)]),
    );
    const version = ledger.published.packages[REGISTRY_PACKAGES[0]!.name]!.version;
    const problems = await compareWithQualified(tarballs, version);

    console.log(`node ${process.version}, publication commit ${sha}`);
    if (problems.length > 0) fail("NOT REPRODUCED: stable equivalence cannot be claimed", problems);
    console.log(`REPRODUCED: package contents of ${version} equal the published tarballs`);
  } finally {
    try {
      git(["worktree", "remove", "--force", tree]);
    } catch {
      // never created
    }
    rmSync(root, { recursive: true, force: true });
  }
} else if (command === "record") {
  const dir = required("dir");
  const commit = git(["rev-parse", "HEAD"]);
  const plan = plannedPublishes(readFileSync(join(dir, "publish-plan.json"), "utf8"));
  const versions = new Set(
    REGISTRY_PACKAGES.map(({ dir: d }) => readManifest(join(repoRoot, d)).version),
  );
  const version = [...versions].sort().join(",");
  const inputs = drift(commit);
  // Stable 1.x: every public package version, whatever the plan publishes.
  const stable = [...versions].some((v) => !v.includes("-") && Number(v.split(".")[0]) >= 1);

  if (stable) {
    const problems = inputs.drift.map((line) => `build input ${line}`);

    problems.push(
      ...(await compareWithQualified(
        new Map(plan.map(({ name, file }) => [name, join(dir, file)])),
        version,
      )),
    );
    if (problems.length > 0) {
      fail("Stable artifacts are not equivalent to the qualified RC; qualify a new RC", problems);
    }
  }

  const manifest: ReleaseManifest = {
    schema: 1,
    commit,
    version,
    runId: process.env["GITHUB_RUN_ID"] ?? "local",
    runAttempt: process.env["GITHUB_RUN_ATTEMPT"] ?? "1",
    node: process.version,
    inputsDigest: inputs.digest,
    packages: plan.map(({ name, version: v, file }) => ({
      name,
      version: v,
      file,
      integrity: sha512(readFileSync(join(dir, file))),
    })),
  };

  writeFileSync(join(dir, "release-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(JSON.stringify(manifest, null, 2));
  console.log(
    stable ? "stable equivalence with the qualified RC: verified" : "not a stable release",
  );
} else if (command === "verify") {
  const dir = required("dir");
  const manifest = JSON.parse(
    readFileSync(join(dir, "release-manifest.json"), "utf8"),
  ) as ReleaseManifest;
  const problems = releaseManifestProblems(
    manifest,
    {
      commit: git(["rev-parse", "HEAD"]),
      runId: process.env["GITHUB_RUN_ID"] ?? "local",
      runAttempt: process.env["GITHUB_RUN_ATTEMPT"] ?? "1",
    },
    plannedPublishes(readFileSync(join(dir, "publish-plan.json"), "utf8")),
    (file) => (existsSync(join(dir, file)) ? sha512(readFileSync(join(dir, file))) : null),
    // What was transferred must be exactly what was recorded: a tarball nobody verified is refused
    // even though the publish plan would not name it.
    (readdirSync(dir, { recursive: true }) as string[])
      .map((file) => file.split("\\").join("/"))
      .filter((file) => file.endsWith(".tgz")),
  );

  if (problems.length > 0)
    fail("Refusing to publish: artifacts differ from the verified ones", problems);
  console.log(`verified ${manifest.packages.length} artifact(s) of ${manifest.commit}`);
} else {
  console.error("Usage: artifacts.ts inputs [--ref=] | reproduce | record --dir= | verify --dir=");
  process.exit(2);
}
