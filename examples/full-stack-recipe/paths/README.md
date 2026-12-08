# Three ways to adopt Strata

The recipe in this directory uses Controllers and Server Components together. Each package also
works without the other. `paths.json` describes the two partial applications as a difference from
the recipe: files to remove, files to replace (the directories beside this file), and packages
that are not installed.

| Path                     | Packages installed                     | What changes from the recipe                                                      |
| ------------------------ | -------------------------------------- | --------------------------------------------------------------------------------- |
| `controllers-only`       | `@strata-sc/core`, `@strata-sc/analog` | No Vite plugin, no `/ssr` contract. The product page is an ordinary Angular page. |
| `server-components-only` | `@strata-sc/server-components`         | No Nitro plugin and no controller. The island calls a native Nitro route instead. |
| `both`                   | all three                              | Nothing: the recipe as written.                                                   |

`pnpm test:adoption-paths` assembles each path outside the workspace, installs the packed
candidate tarballs with the framework versions under qualification, and checks types, the
production build, the HTTP behaviour, a real browser interaction and that the packages a path does
not use are absent from `node_modules` and from the build output.
