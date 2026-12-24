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
import { createAuthoritativeReader, createRegistryReader } from "./lib/registry.ts";
import { plannedPublishes, releaseManifestProblems } from "./lib/release-manifest.ts";
import type { ReleaseManifest } from "./lib/release-manifest.ts";
import { readTarball, sha512 } from "./lib/tarball.ts";

/**
 * Build-input and artifact equivalence (docs/archive/specs/006-stable-artifact-equivalence.md). Publishes
 * nothing.
 *
 *   inputs [--ref=<sha>]   build-input digest of a commit and its drift from the published RC
 *   reproduce              rebuild the published RC's commit in a throwaway worktree and compare it
 *                          with the tarballs npm serves
 *   record --dir=<d>       `d` holds `changeset pack` output. For a stable version, require no input
 *                          drift and content equivalence with the RC; then write release-manifest.json
 *   verify --dir=<d>       immediately before publication: the tarballs are the recorded ones
 *
 * "The RC" is the version npm's `next` tag names, and its commit is the one its git tag names.
 */

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const [command, ...rest] = process.argv.slice(2);
const option = (name: string): string | undefined =>
  rest.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);

const dirs = REGISTRY_PACKAGES.map(({ dir }) => dir);
const reader = createInputReader(repoRoot);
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

interface PublishedRc {
  readonly version: string;
  readonly integrity: string;
  readonly tarball: string;
}

/** The release candidate npm's `next` tag names, only if it was published with provenance. */
async function publishedRc(name: string): Promise<PublishedRc> {
  const tags = await createRegistryReader()(name, "next");
  const version = tags.status === "found" ? tags.distTags["next"] : undefined;

  if (!version || !/-rc\.\d+$/.test(version)) {
    throw new Error(`${name}: npm's next tag names no release candidate`);
  }
  const lookup = await createAuthoritativeReader()(name, version);
  const dist = lookup.status === "found" ? lookup.versions[version]?.dist : undefined;

  if (!dist) throw new Error(`${name}@${version} is not on npm`);
  if (!dist.provenance) throw new Error(`${name}@${version} has no provenance`);

  return { version, integrity: dist.integrity, tarball: dist.tarball };
}

/** The commit the published RC was built from. */
function rcCommit(version: string): string {
  return git(["rev-parse", `refs/tags/${REGISTRY_PACKAGES[0]!.name}@${version}^{commit}`]);
}

/** The published RC tarball, only if its bytes are the ones npm records. */
async function qualifiedTarball(name: string, rc: PublishedRc, into: string): Promise<string> {
  const response = await fetch(rc.tarball, { signal: AbortSignal.timeout(60_000) });

  if (!response.ok) throw new Error(`npm answered ${response.status} for ${rc.tarball}`);
  const bytes = Buffer.from(await response.arrayBuffer());

  if (sha512(bytes) !== rc.integrity) {
    throw new Error(`${name}@${rc.version}: downloaded bytes are not the published artifact`);
  }
  const path = join(into, `${name.replace("@", "").replace("/", "-")}-${rc.version}.tgz`);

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
      const rc = await publishedRc(name);

      if (proposed !== rc.version && !rc.version.startsWith(`${proposed}-`)) {
        problems.push(`${name}: npm's next is ${rc.version}, not a candidate of ${proposed}`);
        continue;
      }
      problems.push(
        ...compareContents(readTarball(await qualifiedTarball(name, rc, work)), readTarball(path), {
          name,
          qualified: rc.version,
          proposed,
        }),
      );
    }

    return problems;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

const inputsOf = (ref: string) => buildInputs(ref, dirs, reader);

if (command === "inputs") {
  const ref = git(["rev-parse", option("ref") ?? "HEAD"]);
  const rc = await publishedRc(REGISTRY_PACKAGES[0]!.name);
  const proposed = inputsOf(ref);
  const drift = inputDrift(inputsOf(rcCommit(rc.version)), proposed);

  console.log(`build inputs of ${ref}: ${proposed.digest}`);
  console.log(
    drift.length === 0
      ? `identical to the published candidate ${rc.version}`
      : `differs from the published candidate ${rc.version} (${drift.length}):\n- ${drift.join("\n- ")}`,
  );
} else if (command === "reproduce") {
  const { version } = await publishedRc(REGISTRY_PACKAGES[0]!.name);
  const sha = rcCommit(version);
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
  const inputs = inputsOf(commit);
  // Stable 1.x: every public package version, whatever the plan publishes.
  const stable = [...versions].some((v) => !v.includes("-") && Number(v.split(".")[0]) >= 1);

  if (stable) {
    const rc = await publishedRc(REGISTRY_PACKAGES[0]!.name);
    const problems = inputDrift(inputsOf(rcCommit(rc.version)), inputs).map(
      (line) => `build input ${line}`,
    );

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
