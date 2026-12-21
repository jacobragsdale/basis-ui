/* What a render does not do again: a view checks and writes its layout's JSON once a layout, so a render with the same
 * layout, as a frame's or a hover's, gives the same checked layout; a grid whose app holds its layout writes none of
 * it as JSON on a render. */

import type { ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { useGridLayout } from "#grid/use-grid-layout.ts";
import type { Layout, LayoutInput } from "#layout/layout.ts";
import { ParallaxProvider } from "#react/provider.tsx";
import { useDataset } from "#react/use-dataset.ts";
import { useParallaxTheme } from "#react/use-theme.ts";
import { useView } from "#react/use-view.ts";

import { startWorker } from "./data.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

function ViewProbe({
  layout,
  seen,
}: {
  readonly layout: LayoutInput;
  readonly seen: (Layout | null)[];
}): ReactNode {
  const dataset = useDataset("trades", null);
  seen.push(useView(dataset, layout).layout);
  return null;
}

function LayoutProbe({
  layout,
  change,
}: {
  readonly layout: LayoutInput;
  readonly change: (next: Layout) => void;
}): ReactNode {
  const [shown] = useGridLayout({ layout, onLayoutChange: change });
  return <p>{shown.group_by?.join(",")}</p>;
}

function ThemeProbe({ read }: { readonly read: (element: Element) => void }): ReactNode {
  const theme = useParallaxTheme();
  return (
    <div
      ref={(element) => {
        if (element !== null) {
          read(element);
          theme.read(element);
        }
      }}
    />
  );
}

describe("reading a canvas's tokens", () => {
  test("computes its element's style once for the tokens and the colours", async () => {
    const computed = vi.spyOn(globalThis, "getComputedStyle");
    const read: Element[] = [];
    await render(
      <ParallaxProvider worker={startWorker}>
        <ThemeProbe
          read={(element) => {
            read.push(element);
          }}
        />
      </ParallaxProvider>,
    );
    await expect.poll(() => read.length).toBeGreaterThan(0);
    const [element] = read;
    expect(computed.mock.calls.filter(([target]) => target === element)).toHaveLength(1);
  });
});

describe("a render with the same layout", () => {
  test("gives a view the layout it checked before, and checks a new one again", async () => {
    const seen: (Layout | null)[] = [];
    const layout = { group_by: ["desk"], measures: [{ aggregate: "count_all" as const }] };
    const screen = await render(
      <ParallaxProvider worker={startWorker}>
        <ViewProbe layout={layout} seen={seen} />
      </ParallaxProvider>,
    );
    await screen.rerender(
      <ParallaxProvider worker={startWorker}>
        <ViewProbe layout={layout} seen={seen} />
      </ParallaxProvider>,
    );
    const [first] = seen;
    expect(first?.group_by).toStrictEqual(["desk"]);
    expect(seen.every((each) => each === first)).toBe(true);
    await screen.rerender(
      <ParallaxProvider worker={startWorker}>
        <ViewProbe layout={{ ...layout, group_by: ["book"] }} seen={seen} />
      </ParallaxProvider>,
    );
    expect(seen.at(-1)?.group_by).toStrictEqual(["book"]);
  });

  test("writes no JSON for a grid whose app holds its layout", async () => {
    const layout = { group_by: ["desk"] };
    const change = vi.fn<(next: Layout) => void>();
    const screen = await render(<LayoutProbe change={change} layout={layout} />);
    const written: unknown[] = [];
    const stringify = JSON.stringify.bind(JSON);
    vi.spyOn(JSON, "stringify").mockImplementation((value: unknown) => {
      written.push(value);
      return stringify(value);
    });
    await screen.rerender(<LayoutProbe change={change} layout={layout} />);
    vi.restoreAllMocks();
    await expect.element(screen.getByText("desk")).toBeVisible();
    expect(written.filter((value) => value === layout)).toStrictEqual([]);
  });
});
