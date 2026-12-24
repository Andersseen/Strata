# Roadmap

What comes next, in order. What already works is in [Compatibility](COMPATIBILITY.md); how it got here is in the
[archive](archive/README.md).

## 1. Next release candidate

Publishes what the December 2026 audit fixed, which `1.0.0-rc.4` does not have:

- Server Components build with Analog 3.
- The readers that take no schema decode split accents and emoji correctly.
- Unknown URLs answer 404 in the recipe and in Relay.

## 2. Last release candidate

Holds the changes that would be breaking after 1.0. They are written; they need a candidate that people can try:

- A 1 MiB default limit on request bodies, adjustable per application and per read.
- The detail of a rejected input, on the server only.
- The `/ssr` contract answers 404 when no route matches.

Both steps can be one candidate.

## 3. 1.0.0

Three conditions:

1. ForgeCMS, a real application, runs on the last candidate without a blocking problem.
2. CI is green on the commit that is published.
3. The maintainer approves it: `changeset pre exit`, the repository variable
   `STRATA_RELEASE_STABLE_1_0=authorized`, and the approval GitHub asks for in the `npm-publish` environment.

Release also refuses a 1.0.0 whose build inputs or package contents differ from the last candidate's.

## 4. After 1.0

- A build warning for server modules that are not marked `server-only`, if it can be done without false positives.
- Move the website and Relay from Analog 2 to Analog 3.

Analog 2 stays supported until 1.0.
