/* Each page of the example loads as its own chunk when it opens, through lazyRouteComponent, as the template's do: the
 * first page loads no other page's code. */

import { expect, test } from "vite-plus/test";

import { routeTree } from "#routes.ts";

test("every page's component loads lazily", () => {
  const pages = Object.values(routeTree.children ?? {});
  expect(pages.length).toBeGreaterThan(0);
  const eager = pages.flatMap((route): string[] => {
    const component: unknown = route.options.component;
    const lazy =
      typeof component === "function" && typeof Reflect.get(component, "preload") === "function";
    return lazy ? [] : [route.id];
  });
  expect(eager).toStrictEqual([]);
});
