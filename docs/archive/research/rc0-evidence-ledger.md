# Historical RC0 evidence ledger (1.0.0-rc.0)

Frozen copy of `tools/release/rc-evidence.json` as it stood on `main` at
`1df244bccfe8cb825b6fe20c6b25811e7a5140e8` (after #235), before the RC4 evidence PR replaces the active
ledger. It is the complete, gate-verified record of the `1.0.0-rc.0` qualification (pre GO, post GO).
Do not edit; reproduce it with `git show 1df244bccfe8cb825b6fe20c6b25811e7a5140e8:tools/release/rc-evidence.json`.

| Identity                          | Value                                                           |
| --------------------------------- | --------------------------------------------------------------- |
| RC0 source candidate              | `97d4029866218c61ac606f0f4196cb0766bb5117`                      |
| Stable baseline harness / frozen  | `4888fe6cfa6ece91901f80b243f66fcbd3358b22` / `e04b7bb1180795f3` |
| Published RC0 harness / frozen    | `857fa821254f9d99c97f9109e3def33847807bc0` / `2fc5213b0a046580` |
| RC0 publication SHA / Release run | `3f6cd0b1a7a14154a29fe6b1711288b0264e93f5` / 46026262608        |

These rows prove RC0 only. None of them is RC4 evidence except the three `baseline-*` rows, and only because
they bind to the baseline harness, not to a candidate (see [RC4 publication recovery](rc4-publication-recovery.md)).

```json
{
  "schema": 2,
  "target": "1.0.0-rc.0",
  "candidate": {
    "sha": "97d4029866218c61ac606f0f4196cb0766bb5117",
    "sourceTree": "ddbe33560d3db649f0a26c078863cdf3ea59249c",
    "lockDigest": "bef09182b2920d6e1148c6369878e187deb3c54bb901c04b881491ba6a23e5c6",
    "configDigest": "bc8de03d27efc8bd6c94e225b922d93cfd434206e8d4379ba786259b6c163628",
    "versions": {
      "@strata-sc/core": "0.2.2",
      "@strata-sc/analog": "0.13.0",
      "@strata-sc/server-components": "0.17.0"
    }
  },
  "baseline": {
    "harnessSha": "4888fe6cfa6ece91901f80b243f66fcbd3358b22",
    "frozenId": "e04b7bb1180795f3",
    "packages": {
      "@strata-sc/core": {
        "version": "0.2.2",
        "integrity": "sha512-Xr6bMt7funa/RtMhr/BTLX548alI8w5/tq/4QIgvk4INEc4nED5CweQUeEujPU6o9/NcJ1XFtqcXPNGjohkHFA=="
      },
      "@strata-sc/analog": {
        "version": "0.13.0",
        "integrity": "sha512-AI3RioayTDdWT+Y0VA3FslbVzNTMtWGump6N1XEWtGk2qqSIb4pWR58QPGnMucCKLN6NVzSXCly9dSeA66OipA=="
      },
      "@strata-sc/server-components": {
        "version": "0.17.0",
        "integrity": "sha512-SOrJTSac6qRhpI8cn3QL4Cr4jslHN0gwTHA9H9iSCepOHhVenzK/tpo0y0GbGh6JqoLd1/qBBx1QUj4uwMr/Og=="
      }
    }
  },
  "published": {
    "harnessSha": "857fa821254f9d99c97f9109e3def33847807bc0",
    "frozenId": "2fc5213b0a046580",
    "packages": {
      "@strata-sc/core": {
        "version": "1.0.0-rc.0",
        "integrity": "sha512-bWViceY3fIFrUDPwAHJkIUTr/PfYAWzK3Qy1nzA3ihh1FGlXcxLcGbP5lGDd8A6O5TjVYsmG8KWN4M/9/tFEMA=="
      },
      "@strata-sc/analog": {
        "version": "1.0.0-rc.0",
        "integrity": "sha512-NgcmdxJTzuUY2UUNhXDo1hviRwQ/e6RllWClLfYA+pxgPIGPTd6dHf0PRNm+PROllfP+NU5h2XOO00ovUR7LFw=="
      },
      "@strata-sc/server-components": {
        "version": "1.0.0-rc.0",
        "integrity": "sha512-WuZYJsed9FWj7eB9QdsXvngtwMciOvw65IOb/fb+2C3bLRnzrMpzfW/PFZT2CzVgDAJoJCxFc0N2lk1z0TyyHA=="
      }
    },
    "publishSha": "3f6cd0b1a7a14154a29fe6b1711288b0264e93f5"
  },
  "rows": [
    {
      "id": "ci-verify",
      "gate": "blocker",
      "artifact": "source-packed",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 45981200362
      },
      "note": "CI push on main, corrected candidate 97d4029 (merge of #206): aggregate Verify success"
    },
    {
      "id": "release-pipeline-observed",
      "gate": "blocker",
      "artifact": "none",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 45694359277
      },
      "note": "Release workflow_run on 36dbd4c: real publish of analog 0.13.0; Version PR or publish, Align npm dist-tags and Verify npm registry steps success. The only pipeline change since is #206 (re-land of #204: the tarball inspector accepts rc prereleases, the rehearsal inspects its tarballs, this acceptance), merged by the maintainer onto 508bb81, whose pipeline equals the observed one. RC0's own publishing run is the first publish through the changed pipeline.",
      "pipelineChange": {
        "pullRequest": 206
      }
    },
    {
      "id": "baseline-frozen",
      "gate": "blocker",
      "artifact": "baseline-registry",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 45779687445
      },
      "note": "Extended suite=all islands=both on 9a9a943 (docs-only from harness 4888fe6): npm ci of frozen e04b7bb1180795f3, 0 failing checks"
    },
    {
      "id": "baseline-deployed",
      "gate": "blocker",
      "artifact": "baseline-registry",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 45779695332
      },
      "note": "Cloudflare registry 0.2.2/0.13.0/0.17.0 on 9a9a943: deployed 9cf0f7a2.strata-fullstack-qualification.pages.dev, S-1 deployed, 0 failing checks"
    },
    {
      "id": "baseline-upgrade-rollback",
      "gate": "blocker",
      "artifact": "baseline-registry",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 45780901828
      },
      "note": "Cloudflare upgrade-rollback on 9a9a943: sc 0.16.0 -> 0.17.0 -> retained 0.16.0 on alias m5-upgrade-rollback, 0 failing checks"
    },
    {
      "id": "island-interaction",
      "gate": "blocker",
      "artifact": "source-packed",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 45981218495
      },
      "note": "Extended suite=all islands=both on main 97d4029: Full-stack performance baseline (islands=both) success"
    },
    {
      "id": "performance-scaling",
      "gate": "blocker",
      "artifact": "source-packed",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 45981218495
      },
      "note": "Extended suite=all islands=both on main 97d4029: controller scaling profile success"
    },
    {
      "id": "ssr-duplicate-install",
      "gate": "blocker",
      "artifact": "source-packed",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 45981218495
      },
      "note": "Extended suite=all islands=both on main 97d4029: SSR contract with a duplicated package installation success"
    },
    {
      "id": "node-production-source",
      "gate": "blocker",
      "artifact": "source-packed",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 45981218495
      },
      "note": "Extended suite=all islands=both on main 97d4029: Node production process, source-packed candidate success"
    },
    {
      "id": "adversarial-security",
      "gate": "blocker",
      "artifact": "source-packed",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 45981218495
      },
      "note": "Extended suite=all islands=both on main 97d4029: source-mutated security qualification success"
    },
    {
      "id": "deployed-source-packed",
      "gate": "blocker",
      "artifact": "source-packed",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 45981222817
      },
      "note": "Qualify Full-Stack Strata on Cloudflare (packed) on main 97d4029: deployed to strata-fullstack-qualification, job success"
    },
    {
      "id": "prerelease-rehearsal",
      "gate": "blocker",
      "artifact": "none",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 45981218495
      },
      "note": "Extended suite=all islands=both on main 97d4029: RC readiness report and non-publishing prerelease rehearsal (inspects the rehearsed tarballs) success"
    },
    {
      "id": "support-contract-review",
      "gate": "blocker",
      "artifact": "none",
      "status": "PASS",
      "proof": {
        "kind": "maintainer-decision",
        "pullRequest": 207
      },
      "note": "Maintainer merge of #207: the RC0 support contract (COMPATIBILITY.md, unchanged since #201) is reviewed for the corrected candidate 97d4029, and #206 is accepted as the one release-pipeline change"
    },
    {
      "id": "rc-publication",
      "gate": "blocker",
      "artifact": "rc-registry",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 46026262608
      },
      "note": "Release workflow_run on 3f6cd0b (merge of Version Packages #203): authorized, RC gate --publishing, Version PR or publish to npm, Align npm dist-tags and Verify npm registry, tags and GitHub Releases success; all three published at 1.0.0-rc.0 with provenance, next and rc on the RC, latest on 0.x"
    },
    {
      "id": "rc-frozen",
      "gate": "blocker",
      "artifact": "rc-registry",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 46057150465
      },
      "note": "Extended suite=all islands=both on main 857fa82 (published RC harness, merge of #208): npm ci of frozen 2fc5213b0a046580, Node + local workerd, success"
    },
    {
      "id": "rc-node-production",
      "gate": "blocker",
      "artifact": "rc-registry",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 46057150465
      },
      "note": "Extended on main 857fa82: Node production process, frozen candidate 2fc5213b0a046580, hosted Linux, success"
    },
    {
      "id": "rc-deployed",
      "gate": "blocker",
      "artifact": "rc-registry",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 46057154593
      },
      "note": "Qualify Full-Stack Strata on Cloudflare (registry) on main 857fa82: core, analog, server-components 1.0.0-rc.0 from npm deployed to strata-fullstack-qualification, 0 failing checks"
    },
    {
      "id": "rc-upgrade-rollback",
      "gate": "blocker",
      "artifact": "rc-registry",
      "status": "PASS",
      "proof": {
        "kind": "hosted-run",
        "runId": 46057670068
      },
      "note": "Qualify Full-Stack Strata on Cloudflare (upgrade-rollback) on main 857fa82: A core 0.2.2/analog 0.13.0/server-components 0.17.0 -> B all three 1.0.0-rc.0, deployed upgrade, stale clients, retained-artifact rollback, 0 failing checks"
    },
    {
      "id": "real-application",
      "gate": "accepted",
      "artifact": "none",
      "status": "NOT RUN",
      "proof": null,
      "note": "separately authorized; required for GA"
    },
    {
      "id": "persistent-node",
      "gate": "accepted",
      "artifact": "none",
      "status": "NOT RUN",
      "proof": null,
      "note": "no authorized target; hosted production-process evidence only"
    },
    {
      "id": "cloudflare-cold-start-memory",
      "gate": "accepted",
      "artifact": "none",
      "status": "NOT RUN",
      "proof": null,
      "note": "the platform exposes no reliable measurement; decision pending"
    },
    {
      "id": "issue-117-transitions",
      "gate": "accepted",
      "artifact": "none",
      "status": "NOT RUN",
      "proof": null,
      "note": "issue #117 stays open; simulated evidence does not count"
    }
  ]
}
```
