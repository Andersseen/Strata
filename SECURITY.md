# Security policy

## Supported versions

| Version                                                                      | Security fixes                                  |
| ---------------------------------------------------------------------------- | ----------------------------------------------- |
| `1.0.0-rc.N` (`next` / `rc` on npm), the newest RC                           | yes; fixes ship in a superseding `1.0.0-rc.N+1` |
| `0.x` (`latest` on npm: core 0.2.2, analog 0.13.0, server-components 0.17.0) | no new releases; upgrade to the RC line         |
| `main`                                                                       | yes                                             |

Strata has no stable release yet. Published versions are never republished or unpublished; a fix is a new
version.

## Reporting a vulnerability

Please do not open a public issue, pull request or discussion for a suspected vulnerability. Instead, report it
privately through GitHub's
[private vulnerability reporting](https://github.com/Andersseen/Strata/security/advisories/new)
with a reproduction, impact assessment, affected commit or package version, and any suggested mitigation.

If that form is not offered (private vulnerability reporting is a repository setting; on 2026-12-04 it was
**not yet enabled**), open an issue that only asks the maintainer for a private channel. Put no technical
detail, reproduction or affected component in it.

We will acknowledge a report within seven days, investigate it privately, and coordinate a fix and disclosure
timeline with the reporter. Please give us a reasonable opportunity to address the issue before sharing it
publicly.
