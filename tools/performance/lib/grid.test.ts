import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  ARMS,
  GRID_ISLAND_COUNTS,
  ISLAND_COUNTS,
  PERF_WIDGETS,
  VARIANT_TOKEN,
  assembleArm,
  gridShape,
} from "./arms.ts";
import type { ArmSpec, IslandCount } from "./arms.ts";
import {
  EXPECTED_EVIDENCE,
  EXPECTED_FULFILMENT_EVIDENCE,
  EXPECTED_GRID_EVIDENCE,
  MARKERS,
  boundaryProblems,
  canariesIn,
  clientMarkersFor,
  counterIslands,
  expectationsFor,
  islandInteractionProblems,
  islandReplayProblems,
  islandsFor,
  ssrProblems,
  tileIslands,
  tileUnitsOf,
} from "./contract.ts";
import type { IslandObservation, IslandReplayObservation } from "./contract.ts";

const repo = join(import.meta.dirname, "..", "..", "..");
const spec = (id: string): ArmSpec => ARMS.find((a) => a.id === id)!;

describe("grid profiles", () => {
  it("are 8, 32 and the bounded stress profile at the protocol's per-host boundary limit", () => {
    const protocol = readFileSync(
      join(repo, "packages/server-components/src/runtime/boundary-protocol.ts"),
      "utf8",
    );
    const limit = Number(/MAX_CLIENT_BOUNDARIES_PER_HOST = (\d+);/.exec(protocol)?.[1]);

    expect(GRID_ISLAND_COUNTS).toEqual([8, 32, 128]);
    expect(Math.max(...ISLAND_COUNTS)).toBe(limit);
  });

  it.each(GRID_ISLAND_COUNTS)(
    "%i islands: three distinct, then tiles, then library counters",
    (n) => {
      const islands = islandsFor(n);
      const { tiles, counters } = gridShape(n);

      expect(islands).toHaveLength(n);
      expect(tiles + counters + 3).toBe(n);
      expect(tiles - counters).toBeLessThanOrEqual(1);
      expect(islands.slice(0, 3).map((i) => i.id)).toEqual(["availability", "stock", "delivery"]);
      expect(new Set(islands.map((i) => i.id)).size).toBe(n);
      expect(new Set(islands.map((i) => i.selector)).size).toBe(n);
      expect(islands.filter((i) => i.tag === "product-tile")).toHaveLength(tiles);
      expect(islands.filter((i) => i.tag === "perf-counter")).toHaveLength(counters);
      // Every request island has its own path: one instance's request can never be counted for another.
      const paths = islands.filter((i) => i.effect === "request").map((i) => i.apiPath);

      expect(new Set(paths).size).toBe(paths.length);
      for (const path of paths)
        expect(paths.filter((other) => other !== path && other.endsWith(path))).toEqual([]);
    },
  );

  it("gives every repeated instance different public inputs and a different expected result", () => {
    const tiles = tileIslands(32);
    const counters = counterIslands(32);

    expect(new Set(tiles.map((t) => t.afterClick)).size).toBe(tiles.length);
    expect(new Set(counters.map((c) => c.initial)).size).toBe(counters.length);
    expect(tileUnitsOf("t001")).toBe(13);
    expect(counters[1]!.after(2)).toBe("Counter c002: 9");
  });

  it("adds the tile and library client markers and the grid server canary", () => {
    expect(clientMarkersFor(8)).toEqual(
      expect.arrayContaining([MARKERS.tileClient, MARKERS.libraryClient]),
    );
    expect(clientMarkersFor(3)).not.toContain(MARKERS.tileClient);

    const d = expectationsFor(spec("D"), 32);
    const a = expectationsFor(spec("A"), 32);
    const browser = (list: typeof d, marker: string) =>
      list.find((e) => e.where === "browser" && e.marker === marker)?.present;

    expect(browser(d, MARKERS.privateGrid)).toBe(false);
    expect(browser(a, MARKERS.privateGrid)).toBe(true);
    expect(browser(d, MARKERS.libraryClient)).toBe(true);
    expect(canariesIn(`x ${MARKERS.privateGrid}`)).toEqual([MARKERS.privateGrid]);
  });
});

// ---------------------------------------------------------------------------

/** A grid SSR document built from the contract itself; `strata` adds boundary markup. */
function gridHtml(n: IslandCount, strata: boolean, edit: (html: string) => string = (h) => h) {
  const boundary = (tag: string) =>
    strata
      ? ` data-strata-client="${tag}" data-strata-protocol="1" data-strata-props="{&quot;x&quot;:1}"`
      : "";
  const islands = islandsFor(n)
    .map((island) => {
      const slot = island.id.includes(":") ? ` data-slot="${island.id.split(":")[1]}"` : "";
      const productId = island.id.includes(":") ? "" : ' data-product-id="42"';

      return `<${island.tag}${slot}${boundary(island.tag)}><button${productId}>go</button><output>${island.initial}</output></${island.tag}>`;
    })
    .join("");

  return edit(
    `<title>Strata performance baseline</title><article data-evidence="${EXPECTED_EVIDENCE}" data-fulfilment="${EXPECTED_FULFILMENT_EVIDENCE}" data-grid="${EXPECTED_GRID_EVIDENCE}"><h1>Product 42</h1><p id="server-tier">Tier: premium</p><p id="ship-from">Ships from: EU-South</p>${islands}</article>`,
  );
}

describe("grid SSR and boundary contract", () => {
  it.each(GRID_ISLAND_COUNTS)("accepts a complete %i-island document", (n) => {
    expect(ssrProblems({ status: 200, body: gridHtml(n, false) }, n)).toEqual([]);
    expect(boundaryProblems(gridHtml(n, true), true, n)).toEqual([]);
    expect(boundaryProblems(gridHtml(n, false), false, n)).toEqual([]);
  });

  it("rejects a missing, a duplicated and a stale-state repeated instance", () => {
    const missing = gridHtml(32, false, (h) =>
      h.replace(/<product-tile data-slot="t004"[^]*?<\/product-tile>/, ""),
    );
    const duplicated = gridHtml(32, false, (h) =>
      h.replace('data-slot="t005"', 'data-slot="t004"'),
    );
    const stale = gridHtml(32, false, (h) => h.replace("Counter c003: 14", "Counter c003: 15"));

    expect(ssrProblems({ status: 200, body: missing }, 32)).toEqual(
      expect.arrayContaining([
        "14 tiles rendered, expected 15",
        "tile:t004 is not rendered exactly once",
      ]),
    );
    expect(ssrProblems({ status: 200, body: duplicated }, 32)).toEqual(
      expect.arrayContaining([
        "tile:t004 is not rendered exactly once",
        "tile:t005 is not rendered exactly once",
      ]),
    );
    expect(ssrProblems({ status: 200, body: stale }, 32)).toContain("counter:c003 initial state");
  });

  it("rejects missing grid server evidence", () => {
    const body = gridHtml(8, false, (h) => h.replace(EXPECTED_GRID_EVIDENCE, "none"));

    expect(ssrProblems({ status: 200, body }, 8)).toContain("grid server evidence");
  });

  it("counts repeated boundary identities exactly", () => {
    const lost = gridHtml(32, true, (h) =>
      h.replace(
        ' data-strata-client="perf-counter" data-strata-protocol="1" data-strata-props="{&quot;x&quot;:1}"',
        "",
      ),
    );
    const swapped = gridHtml(32, true, (h) =>
      h.replace('data-strata-client="perf-counter"', 'data-strata-client="product-tile"'),
    );
    const foreign = gridHtml(8, true, (h) =>
      h.replace('data-strata-client="perf-counter"', 'data-strata-client="perf-other"'),
    );

    expect(boundaryProblems(lost, true, 32)).toEqual(
      expect.arrayContaining([
        "31 boundaries, expected 32",
        "13 boundaries for perf-counter, expected 14",
      ]),
    );
    expect(boundaryProblems(swapped, true, 32)).toEqual(
      expect.arrayContaining(["16 boundaries for product-tile, expected 15"]),
    );
    expect(boundaryProblems(foreign, true, 8)).toContain(
      "unexpected boundary identity: perf-other",
    );
  });

  it("still rejects a private canary in one of 128 serialized prop sets", () => {
    const html = gridHtml(128, true, (h) => h.replace("{&quot;x&quot;:1}", MARKERS.privateGrid));

    expect(boundaryProblems(html, true, 128)).toContain(
      "a private canary is in a boundary's props",
    );
  });
});

// ---------------------------------------------------------------------------

describe("grid interaction and replay judgments", () => {
  const specs = islandsFor(8);
  const good = (): IslandObservation[] =>
    specs.map((s, index) => ({
      id: s.id,
      count: 1,
      reused: true,
      before: s.initial,
      requests: 1,
      statusesAfterClick: Object.fromEntries(
        specs.map((other, j) => [other.id, j <= index ? other.afterClick : other.initial]),
      ),
    }));

  it("accepts one effect per click on every instance, others untouched", () => {
    expect(islandInteractionProblems(specs, good())).toEqual([]);
  });

  it("rejects a click on one tile that also changes its sibling instance", () => {
    const observations = good();
    const t1 = observations.findIndex((o) => o.id === "tile:t001");
    const t2 = specs[t1 + 1]!;

    observations[t1] = {
      ...observations[t1]!,
      statusesAfterClick: { ...observations[t1]!.statusesAfterClick, [t2.id]: t2.afterClick },
    };

    expect(islandInteractionProblems(specs, observations)).toContain(
      `tile:t001 click: tile:t002 shows "${t2.afterClick}", expected "${t2.initial}"`,
    );
  });

  it("names a duplicated local effect as an effect, not a request", () => {
    const observations = good().map((o) => (o.id === "counter:c001" ? { ...o, requests: 2 } : o));

    expect(islandInteractionProblems(specs, observations)).toContain(
      "counter:c001: 2 effect(s), expected exactly 1",
    );
  });

  it("judges replayed local counters by clicks, request islands by their one answer", () => {
    const replay = (overrides: Partial<Record<string, Partial<IslandReplayObservation>>> = {}) =>
      specs.map((s, index) => {
        const clicks = index === 0 ? 2 : 1;

        return {
          id: s.id,
          count: 1,
          reused: true,
          clicks,
          requestsBeforeHydration: 0,
          requests: clicks,
          status: s.after(clicks),
          ...overrides[s.id],
        };
      });

    expect(islandReplayProblems(specs, replay())).toEqual([]);
    expect(
      islandReplayProblems(
        specs,
        replay({ "counter:c002": { status: "Counter c002: 9", requests: 2 } }),
      ),
    ).toEqual(
      expect.arrayContaining([
        "counter:c002: 2 effect(s) for 1 early click(s)",
        'counter:c002: shows "Counter c002: 9", expected "Counter c002: 8"',
      ]),
    );
  });
});

// ---------------------------------------------------------------------------

describe("assembleArm with a grid profile", () => {
  function template(): string {
    const root = mkdtempSync(join(tmpdir(), "perf-grid-test-"));
    const put = (path: string, text: string): void => {
      mkdirSync(join(root, path, ".."), { recursive: true });
      writeFileSync(join(root, path), text);
    };

    put("common/package.json", JSON.stringify({ dependencies: { h3: "1.0.0" } }));
    put("common/src/app/products/repo.ts", `${VARIANT_TOKEN}\n\nexport const x = 1;\n`);
    put("variants/page-plain/src/details.ts", "plain-1");
    put("variants/page-server-component/src/details.ts", "sc-1");
    put("variants/page-server-component/vite.config.ts", "sc-vite-1");
    put("variants/api-native/src/api.ts", "native-1");
    put("variants/api-controller/src/api.ts", "controller-1");
    put("islands-3/common/src/fulfilment.ts", "f");
    put("islands-3/page-plain/src/details.ts", "plain-3");
    put("islands-3/page-server-component/src/details.ts", "sc-3");
    put("islands-3/api-native/src/stock.ts", "native-stock");
    put("islands-3/api-controller/src/api.ts", "controller-3");
    put("islands-grid/common/src/grid.ts", `${VARIANT_TOKEN}\n\nexport const g = 1;\n`);
    put("islands-grid/page-plain/src/details.ts", "plain-grid");
    put("islands-grid/page-server-component/src/details.ts", "sc-grid");
    put("islands-grid/page-server-component/vite.config.ts", "sc-vite-grid");
    put("islands-grid/api-native/src/tiles.ts", "native-tiles");
    put("islands-grid/api-controller/src/api.ts", "controller-grid");

    return root;
  }

  const assemble = (arm: ArmSpec, islands: IslandCount, root = template()) => {
    const destination = mkdtempSync(join(tmpdir(), "perf-grid-out-"));

    return {
      destination,
      ...assembleArm({
        template: root,
        destination,
        arm,
        tarballs: {
          "@strata-sc/core": "/t/core.tgz",
          "@strata-sc/analog": "/t/analog.tgz",
          "@strata-sc/server-components": "/t/sc.tgz",
        },
        islands,
        widgetsTarball: "/t/widgets.tgz",
      }),
    };
  };
  const text = (dir: string, path: string) => readFileSync(join(dir, path), "utf8");

  it("layers islands-3 then islands-grid and writes the profile's grid size", () => {
    const root = template();

    for (const arm of ARMS) {
      const { destination, dependencies } = assemble(arm, 32, root);

      expect(text(destination, "src/details.ts")).toBe(
        arm.page === "plain" ? "plain-grid" : "sc-grid",
      );
      expect(text(destination, "src/api.ts")).toBe(
        arm.api === "controller" ? "controller-grid" : "native-1",
      );
      expect(existsSync(join(destination, "src/fulfilment.ts"))).toBe(true);
      expect(existsSync(join(destination, "src/stock.ts"))).toBe(arm.api === "native");
      expect(text(destination, "src/app/products/grid.generated.ts")).toContain("GRID_TILES = 15;");
      expect(text(destination, "src/app/products/grid.generated.ts")).toContain(
        "GRID_COUNTERS = 14;",
      );
      // The library is installed in every arm, the baseline included: it is not Strata.
      expect(dependencies[PERF_WIDGETS]).toBe("file:/t/widgets.tgz");
      expect(Object.keys(dependencies).some((name) => name.startsWith("@strata-sc/"))).toBe(
        arm.id !== "A",
      );
      expect(text(destination, "src/grid.ts").includes("server-only")).toBe(
        arm.page === "server-component",
      );
    }
    expect(text(assemble(spec("C"), 8, root).destination, "vite.config.ts")).toBe("sc-vite-grid");
  });

  it("requires the library tarball and never lets the grid replace a profile-common file", () => {
    const root = template();

    expect(() =>
      assembleArm({
        template: root,
        destination: mkdtempSync(join(tmpdir(), "perf-grid-out-")),
        arm: spec("A"),
        tarballs: {},
        islands: 8,
      }),
    ).toThrow(/widgets/);

    writeFileSync(join(root, "islands-grid", "page-plain", "src", "fulfilment.ts"), "x");
    expect(() => assemble(spec("A"), 8, root)).toThrow(
      /overrides another file: src\/fulfilment.ts/,
    );
  });

  it("refuses a hand-written grid size", () => {
    const root = template();

    mkdirSync(join(root, "islands-grid", "common", "src", "app", "products"), { recursive: true });
    writeFileSync(
      join(root, "islands-grid", "common", "src", "app", "products", "grid.generated.ts"),
      "",
    );
    expect(() => assemble(spec("A"), 8, root)).toThrow(/grid.generated.ts/);
  });

  it("leaves the one- and three-island assemblies without the library", () => {
    const root = template();
    const destination = mkdtempSync(join(tmpdir(), "perf-grid-out-"));
    const { dependencies } = assembleArm({
      template: root,
      destination,
      arm: spec("D"),
      tarballs: {
        "@strata-sc/core": "/t/core.tgz",
        "@strata-sc/analog": "/t/analog.tgz",
        "@strata-sc/server-components": "/t/sc.tgz",
      },
      islands: 3,
    });

    expect(dependencies[PERF_WIDGETS]).toBeUndefined();
    expect(existsSync(join(destination, "src/app/products/grid.generated.ts"))).toBe(false);
  });
});
