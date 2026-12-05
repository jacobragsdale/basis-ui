// @vitest-environment happy-dom
/* The controls a component's docs name, the `@controls` of its doc comment, which `vp run docs NAME` prints under "In a
 * test" so an app's test queries `Select 1001` without reading the package's built files: each component that lists
 * them is rendered here, in scenes that show them, and every control it lists is found by its role and accessible
 * name, or, for `ROLE holding "TEXT"`, by the text an element of the role holds. A label renamed in the code, or a
 * control the docs name and the component no longer renders, fails here; a component given `@controls` without a
 * scene here fails too. A name's `{braces}` take a scene's values for them. */

import { readFileSync } from "node:fs";
import path from "node:path";

import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, test } from "vite-plus/test";

import { catalogueSchema } from "#catalogue/format.ts";
import type { CatalogueComponent, CatalogueControl } from "#catalogue/format.ts";

import { dataScenes } from "./control-scenes-data.tsx";
import type { Scene } from "./control-scenes-data.tsx";
import { otherScenes } from "./control-scenes.tsx";

afterEach(cleanup);

/** The catalogue, read by its path: happy-dom's URL, which this file runs under, reads no file. */
const cataloguePath = path.join(import.meta.dirname, "../catalogue.json");
const catalogue = catalogueSchema.parse(JSON.parse(readFileSync(cataloguePath, "utf8")));

const scenes: Readonly<Record<string, readonly Scene[]>> = { ...dataScenes, ...otherScenes };

/** Every name `name` stands for with the scene's values in its braces; none when a brace has no value. */
function namesOf(name: string, values: Scene["values"]): string[] {
  const brace = /\{(?<key>[^}]+)\}/u.exec(name);
  const key = brace?.groups?.["key"];
  if (brace === null || key === undefined) {
    return [name];
  }
  const value = values[key];
  const options = value === undefined ? [] : [value].flat();
  return options.flatMap((option) => namesOf(name.replace(brace[0], option), values));
}

/** Whether the document shows `control` named `name`. */
function shows(control: CatalogueControl, name: string): boolean {
  if (control.holding === true) {
    return screen
      .queryAllByRole(control.role)
      .some((element) => (element.textContent ?? "").replaceAll(/\s+/gu, " ").includes(name));
  }
  return screen.queryAllByRole(control.role, { name }).length > 0;
}

/** How a control reads in a failure. */
function described(control: CatalogueControl): string {
  return `${control.role}${control.holding === true ? " holding" : ""} "${control.name}"`;
}

/** The controls of `component` the document shows now, with `scene`'s values in their names. */
function shownNow(component: CatalogueComponent, scene: Scene): CatalogueControl[] {
  return (component.controls ?? []).filter((control) =>
    namesOf(control.name, scene.values).some((name) => shows(control, name)),
  );
}

/** The controls of `component` that `scene` shows, as it first renders and once its steps are taken: an open popup
 * may hide what is outside it from the accessibility tree, as a picker's label. */
async function shownIn(component: CatalogueComponent, scene: Scene): Promise<CatalogueControl[]> {
  const user = userEvent.setup();
  render(scene.view());
  const first = shownNow(component, scene);
  await scene.steps?.(user);
  const shown = [...first, ...shownNow(component, scene)];
  cleanup();
  return shown;
}

/** The controls of `component` that none of `given` shows, each scene rendered alone, after the one before. */
async function unshown(
  component: CatalogueComponent,
  given: readonly Scene[],
  found: ReadonlySet<CatalogueControl> = new Set(),
): Promise<string[]> {
  const [scene, ...rest] = given;
  if (scene === undefined) {
    return (component.controls ?? [])
      .filter((control) => !found.has(control))
      .map((control) => described(control));
  }
  const shown = await shownIn(component, scene);
  return unshown(component, rest, new Set([...found, ...shown]));
}

const documented = catalogue.components.filter(
  (component) => component.controls !== undefined && component.module === "@basis/ui",
);

test("every component whose docs list its controls has a scene here", () => {
  expect(documented.map((component) => component.name).toSorted()).toStrictEqual(
    Object.keys(scenes).toSorted(),
  );
});

describe("the controls a component's docs name are the ones it renders", () => {
  test.each(documented.map((component) => [component.name, component] as const))(
    "%s",
    { timeout: 20_000 },
    async (_name, component) => {
      expect(await unshown(component, scenes[component.name] ?? [])).toStrictEqual([]);
    },
  );
});
