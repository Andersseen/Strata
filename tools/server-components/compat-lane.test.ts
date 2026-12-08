import { describe, expect, it } from "vitest";

import {
  ANGULAR_LANE_ENV,
  angularLane,
  angularLaneProblems,
  applyAngularLane,
  ANGULAR_BUILD_LANE_ENV,
  angularBuildLane,
} from "./lib/compat-lane.ts";

describe("Angular compatibility lane", () => {
  it("is off unless an exact version is requested", () => {
    expect(angularLane({})).toBeUndefined();
    expect(angularLane({ [ANGULAR_LANE_ENV]: "" })).toBeUndefined();
    expect(angularLane({ [ANGULAR_LANE_ENV]: "22.3.0" })).toBe("22.3.0");
    expect(angularLane({ [ANGULAR_LANE_ENV]: "22.4.0-next.1" })).toBe("22.4.0-next.1");
  });

  it.each(["^22.3.0", "22.x", "latest", "22.3", "v22.3.0", "22.3.0 || 22.2.7"])(
    "refuses %s: a lane is one exact version",
    (value) => {
      expect(() => angularLane({ [ANGULAR_LANE_ENV]: value })).toThrow(/exact Angular version/);
    },
  );

  it("refuses another major than the candidate declares", () => {
    expect(() => angularLane({ [ANGULAR_LANE_ENV]: "23.0.0" })).toThrow(/outside the Angular 22/);
    expect(() => angularLane({ [ANGULAR_LANE_ENV]: "21.2.0" })).toThrow(/outside the Angular 22/);
  });

  it("moves every @angular package in both sections and nothing else", () => {
    const manifest = {
      dependencies: {
        "@angular/core": "22.2.7",
        "@angular/common": "22.2.7",
        "@analogjs/router": "2.8.1",
        "@strata-sc/core": "1.0.0-rc.0",
      },
      devDependencies: {
        "@angular/build": "22.2.7",
        "@angular/compiler-cli": "22.2.7",
        vite: "8.3.8",
      },
    };

    expect(applyAngularLane(manifest, "22.3.0")).toEqual([
      "@angular/core 22.2.7 → 22.3.0",
      "@angular/common 22.2.7 → 22.3.0",
      "@angular/build 22.2.7 → 22.3.0",
      "@angular/compiler-cli 22.2.7 → 22.3.0",
    ]);
    expect(manifest.dependencies["@analogjs/router"]).toBe("2.8.1");
    expect(manifest.dependencies["@strata-sc/core"]).toBe("1.0.0-rc.0");
    expect(manifest.devDependencies.vite).toBe("8.3.8");
    expect(angularLaneProblems(manifest, "22.3.0")).toEqual([]);
  });

  it("reports a manifest the lane did not fully apply to", () => {
    const manifest = {
      dependencies: { "@angular/core": "22.3.0", "@angular/common": "22.2.7" },
      devDependencies: { "@angular/build": "^22.3.0" },
    };

    expect(angularLaneProblems(manifest, "22.3.0")).toEqual([
      "@angular/common@22.2.7",
      "@angular/build@^22.3.0",
    ]);
  });

  it("moves @angular/build to its own exact version when one is given", () => {
    const manifest = {
      dependencies: { "@angular/core": "22.2.7" },
      devDependencies: { "@angular/build": "22.2.7", "@angular/compiler-cli": "22.2.7" },
    };

    expect(angularBuildLane({}, "22.3.2")).toBe("22.3.2");
    expect(angularBuildLane({ [ANGULAR_BUILD_LANE_ENV]: "22.3.0" }, "22.3.2")).toBe("22.3.0");
    expect(() => angularBuildLane({ [ANGULAR_BUILD_LANE_ENV]: "^22.3.0" }, "22.3.2")).toThrow();
    expect(applyAngularLane(manifest, "22.3.2", "22.3.0")).toEqual([
      "@angular/core 22.2.7 → 22.3.2",
      "@angular/build 22.2.7 → 22.3.0",
      "@angular/compiler-cli 22.2.7 → 22.3.2",
    ]);
    expect(angularLaneProblems(manifest, "22.3.2", "22.3.0")).toEqual([]);
    expect(angularLaneProblems(manifest, "22.3.2")).toEqual(["@angular/build@22.3.0"]);
  });
});
