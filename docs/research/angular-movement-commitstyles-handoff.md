---
type: research
---

# Handoff: angular-movement `commitStyles` on a removed target

For the Angular Movement maintainer. Strata does not patch the library.

- **Version:** `angular-movement@1.2.0` (latest on 2026-12-04), `fesm2022/angular-movement.mjs`.
- **Symptom:** `Animation.commitStyles: Target is not rendered`, Firefox (Playwright 1.65). Chromium and
  WebKit raised nothing in the same run.
- **Cause:** `BaseAnimationPlayer.attachAnimation` calls `animation.commitStyles?.()` in its `finish`
  listener without checking that the target is still rendered. `commitStyles()` throws
  `InvalidStateError` in that case.
- **Minimal reproduction:** put `moveStagger` on a list of `move="fade-left"` children inside an overlay,
  open it, remove it before the stagger ends. On the Strata site: open the mobile menu at 390 px and press
  Escape after 0–300 ms, a few times.
- **Suggested fix:** guard the call with `target.isConnected` and a rendered check, or catch
  `InvalidStateError` around `commitStyles()` only.
- **Local mitigation:** `site-header.component.ts` cancels the drawer's running animations when it starts
  closing. The regression is `closing the mobile menu mid-animation raises no error` in
  `apps/www/e2e/landing.spec.ts`. Remove both workarounds only after a fixed release passes that test.
