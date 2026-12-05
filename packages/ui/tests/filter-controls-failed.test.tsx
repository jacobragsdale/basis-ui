// @vitest-environment happy-dom
/* A range filter whose module fails to load, as after a deploy has replaced the chunk an open page asks for: its field
 * says so and the error goes to telemetry, while the rest of the bar and the page stand. The bar's lazy load itself is
 * tested in the gallery, in a browser. */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { TelemetryContext } from "#shell/telemetry.ts";
import type { Telemetry } from "#shell/telemetry.ts";
import { FilterControl } from "#components/filter-controls.tsx";

vi.mock("#components/filter-controls-ranges.tsx", () => {
  throw new Error("Failed to fetch dynamically imported module: filter-controls-ranges.js");
});

/** A handler that does nothing: the test never needs what it is told. */
function ignore(): void {
  // Nothing to record.
}

afterEach(() => {
  cleanup();
});

describe("a range filter whose module fails to load", () => {
  test("says so in its own field, reports it, and leaves the bar standing", async () => {
    const reported: unknown[] = [];
    const telemetry: Telemetry = {
      error: (_error, attributes) => {
        reported.push(attributes);
      },
      event: vi.fn<Telemetry["event"]>(),
      timing: vi.fn<Telemetry["timing"]>(),
    };
    vi.spyOn(console, "error").mockReturnValue();
    render(
      <TelemetryContext value={telemetry}>
        <p>Trades</p>
        <FilterControl
          definition={{ kind: "dateRange", label: "Settles" }}
          value={undefined}
          onChange={ignore}
        />
      </TelemetryContext>,
    );
    expect(
      await screen.findByText("This filter could not load: reload the page to try again."),
    ).toBeDefined();
    expect(screen.getByText("Settles")).toBeDefined();
    expect(screen.getByText("Trades")).toBeDefined();
    expect(reported).toStrictEqual([{ source: "filter-bar" }]);
    vi.restoreAllMocks();
  });
});
