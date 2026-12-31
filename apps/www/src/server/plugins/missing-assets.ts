import { getResponseStatus, setResponseHeader } from "h3";
import { defineNitroPlugin } from "nitropack/runtime";

/**
 * `/assets/**` is cached for a year, and that rule also reaches the 404 of a file that is not there.
 * While a deployment spreads, a new page can ask for a file that the answering server does not have
 * yet: kept for a year, that 404 would leave the page without its JavaScript.
 */
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook("beforeResponse", (event) => {
    if (event.path.startsWith("/assets/") && getResponseStatus(event) >= 400) {
      setResponseHeader(event, "cache-control", "no-store");
    }
  });
});
