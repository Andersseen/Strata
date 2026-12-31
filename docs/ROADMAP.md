# Roadmap

What comes next, in order. What already works is in [Compatibility](COMPATIBILITY.md); how it got here is in the
[archive](archive/README.md).

## 1. Try the release candidate

`1.0.0-rc.6` holds what the December 2026 audits fixed and the changes that would be breaking after 1.0. If using it
shows a problem, another candidate follows.

## 2. 1.0.0

Three conditions:

1. ForgeCMS, a real application, runs on the last candidate without a blocking problem.
2. CI is green on the commit that is published.
3. The maintainer approves it: `changeset pre exit`, the repository variable
   `STRATA_RELEASE_STABLE_1_0=authorized`, and the approval GitHub asks for in the `npm-publish` environment.

Release also refuses a 1.0.0 whose build inputs or package contents differ from the last candidate's.

## 3. After 1.0

- A build warning for server modules that are not marked `server-only`, if it can be done without false positives.
- Move the website and Relay from Analog 2 to Analog 3.

Analog 2 stays supported until 1.0.
