import { render, screen } from "@testing-library/angular";
import { describe, expect, it } from "vitest";

import LandingPage from "./pages/index.page";

describe("LandingPage", () => {
  it("composes the public landing page from its section components", async () => {
    await render(LandingPage);

    expect(
      screen.getByRole("heading", { name: /the server layer angular was missing/i }),
    ).not.toBeNull();
    expect(
      screen.getByRole("heading", { name: /angular components that stay on the server/i }),
    ).not.toBeNull();
    expect(screen.getByRole("heading", { name: /one explicit boundary/i })).not.toBeNull();
    expect(
      screen.getByRole("heading", { name: /next to what angular already does/i }),
    ).not.toBeNull();
    expect(
      screen.getByRole("heading", { name: /controllers, when you need http/i }),
    ).not.toBeNull();
    expect(screen.getByRole("heading", { name: /four steps to the first island/i })).not.toBeNull();
  });
});
