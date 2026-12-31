import { afterNextRender, DestroyRef, Directive, DOCUMENT, inject, signal } from "@angular/core";

/**
 * An `output` that announces its changes, but not the page load. `output` is a live region, and this
 * site reveals its content after hydration, so a screen reader would read every one of them at once.
 * It stays quiet until the reader first uses the page, which is always before a value can change.
 */
@Directive({
  selector: "output[strataLiveOutput]",
  host: { "[attr.aria-live]": "live()" },
})
export class LiveOutputDirective {
  protected readonly live = signal<"off" | "polite">("off");

  constructor() {
    const document = inject(DOCUMENT);
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      // An island hydrates after the page is shown: the reader may already be using the page.
      if (document.activeElement && document.activeElement !== document.body) {
        this.live.set("polite");
        return;
      }

      const controller = new AbortController();
      const activate = () => {
        this.live.set("polite");
        controller.abort();
      };

      for (const event of ["pointerdown", "keydown", "focusin", "click"]) {
        document.addEventListener(event, activate, { capture: true, signal: controller.signal });
      }
      destroyRef.onDestroy(() => controller.abort());
    });
  }
}
