---
title: "Strata, Angular SSR and @defer"
description: "What reaches the browser, what hydrates and what the build checks, and when you do not need Strata."
group: "Start here"
order: 2
---

<!-- Generated from docs/COMPARISON.md by apps/www/scripts/public-docs.ts. Do not edit. -->

Angular already renders on the server and can hydrate a page in parts. This page says what Strata adds, and when you
do not need it. It is about Server Components; controllers do not replace anything in Angular.

## At a glance

| Question                                     | Angular SSR and hydration                            | `@defer` with incremental hydration                                                                                | Strata Server Component                                                              |
| -------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| What reaches the browser                     | The HTML and the code of every component on the page | The HTML; the code of a block when its `hydrate` trigger fires                                                     | The HTML and the code of the islands. The component's own code is not in the build   |
| What hydrates                                | The whole application                                | Each block when its trigger fires, its parents first. With `hydrate never`, nothing inside it                      | Only elements marked `[strataClient]`, when the page loads                           |
| A static part with an interactive one inside | Both hydrate                                         | Not with `hydrate never`: it also stops the blocks nested in it                                                    | Yes: the island hydrates and the part around it does not                             |
| What the build checks                        | Nothing about where code runs                        | Nothing about where code runs. The block's code is a public file, because a later visit in the browser can load it | It fails if browser code reaches a Server Component or a module marked `server-only` |
| Navigation inside the app                    | Angular Router, without a new document               | Angular Router. The `hydrate` triggers only apply to the first load; later the ordinary trigger does               | A new document request                                                               |

Sources: Angular's guides to [hydration](https://angular.dev/guide/hydration),
[incremental hydration](https://angular.dev/guide/incremental-hydration) and
[`@defer`](https://angular.dev/guide/templates/defer), and the [Server Components](/docs/packages/server-components)
reference. They work together: an island can use `@defer` in its own template.

## Use Strata when

- A page needs heavy code only to produce HTML: Markdown, highlighting, formatting, large tables of data.
- Static content and interactive parts are mixed, and you want to choose the interactive ones by hand.
- A leak of server code must be a build error, not something a review has to catch.

[This demonstration](https://strata.andersseen.dev/demos/markdown) shows the first case beside the same page without
Strata, with the JavaScript each one downloads.

## Do not use it when

- **The page is an application, not a document.** If most of it reacts to the user, everything is an island and Strata
  only adds rules.
- **Navigation without reloading matters more than the size of the first load.** Entering a Server Component is always
  a document request.
- **You only want to delay code.** `@defer` does that, with no extra package.
- **One route needs finished HTML or data.** An Analog `load` function already keeps that work on the server.
- **You need a stable API today.** Strata is a release candidate.

## Limits

A Server Component cannot have event handlers, `@defer` blocks or browser APIs in its own template: they go inside an
island. The data an island receives is plain, public and written in the page. The build protects the modules you mark
and the Server Components themselves; it does not know that an unmarked module is private.
