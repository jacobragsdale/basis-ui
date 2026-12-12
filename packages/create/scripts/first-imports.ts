/* What the template's first-imports stage (prove.ts) adds to the app it made: a page of the imports an agent's first
 * pages make that the template's do not, its route, and the lines by which Vite says it found a dependency mid-run. A
 * dependency found then makes Vite bundle every one again and reload the tests' page, whose modules loaded before the
 * reload keep the old React and those after take the new: `Cannot read properties of null (reading 'useId')`. */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { StageError, git, run, runCaptured } from "./stage.ts";
import type { Stage, Work } from "./stage.ts";

/* A page of what an agent's first pages import that the template's do not, besides the form `vp run new form` writes:
 * a date picker with the business-day calendar of @basis/ui/dates, a sum from @basis/ui/numbers, a table, and
 * @basis/ui/analytics's provider, which a grid or a chart sits in, from the package's one module. */
const firstImportsPage = `import { DataTable, DatePicker, Field, FieldLabel, Page, TypographyP } from "@basis/ui";
import type { DataTableColumn } from "@basis/ui";
import { ParallaxProvider } from "@basis/ui/analytics";
import { addBusinessDays } from "@basis/ui/dates";
import { sumPrecise } from "@basis/ui/numbers";
import type { ReactElement } from "react";

interface Lot {
  readonly id: string;
  readonly face: number;
}

const lots: readonly Lot[] = [
  { face: 1_000_000, id: "A" },
  { face: 2_500_000, id: "B" },
];

const columns: readonly DataTableColumn<Lot>[] = [
  { header: "Lot", id: "id", identifier: true, value: (row) => row.id },
  { header: "Face", id: "face", value: (row) => row.face, variant: "numeric" },
];

function FirstImportsPage(): ReactElement {
  return (
    <Page title="First imports">
      <ParallaxProvider>
        <Field>
          <FieldLabel htmlFor="settle">Settle</FieldLabel>
          <DatePicker id="settle" min={addBusinessDays(Temporal.PlainDate.from("2026-12-04"), 2)} />
        </Field>
        <TypographyP>Total face {String(sumPrecise(lots.map((lot) => lot.face)))}</TypographyP>
        <DataTable label="Lots" columns={columns} data={lots} getRowId={(row) => row.id} />
      </ParallaxProvider>
    </Page>
  );
}

export { FirstImportsPage };
`;

const firstImportsRoute = `const firstImportsRoute = createRoute({
  component: lazyRouteComponent(async () => import("./pages/first-imports.tsx"), "FirstImportsPage"),
  getParentRoute: () => rootRoute,
  path: "/first-imports",
  staticData: { title: "First imports" },
});

`;

/** Writes the first imports' page into the app, and its route among the root's children, as the template's routes make
 * them with `rootRoute.addChildren`. */
function addFirstImports(work: Work): void {
  writeFileSync(path.join(work.app, "src", "pages", "first-imports.tsx"), firstImportsPage);
  const routes = path.join(work.app, "src", "routes.ts");
  const text = readFileSync(routes, "utf8");
  const children = "rootRoute.addChildren([";
  if (!text.includes("const routeTree") || !text.includes(children)) {
    throw new StageError(`src/routes.ts makes no routeTree with ${children}`);
  }
  writeFileSync(
    routes,
    text
      .replace("const routeTree", `${firstImportsRoute}const routeTree`)
      .replace(children, `${children}firstImportsRoute, `),
  );
}

/** What Vite prints when it finds a dependency mid-run and reloads the tests' page, which a test may survive. */
const lateDependency = /optimized dependencies changed|Vite unexpectedly reloaded a test/u;

/* With the cache verify's tests left, as an agent's app has one: a form `vp run new form` writes and a page of other
 * first imports, then one `vp test`, which must pass with nothing bundled mid-run, since a dependency Vite finds then
 * reloads the tests' page onto a second React. Then the app is put back as it was, for the stages after. */
const firstImportsStage: Stage = {
  name: "first-imports",
  run: (work): void => {
    run(work.env, work.app, [
      "vp",
      "run",
      "new",
      "form",
      "settle",
      "--operation",
      "record_settlement",
    ]);
    addFirstImports(work);
    run(work.env, work.app, ["vp", "run", "sync"]);
    const output = runCaptured(work.env, work.app, ["vp", "test"]);
    if (lateDependency.test(output)) {
      throw new StageError(
        "vp test bundled a dependency mid-run and reloaded the tests' page, as the line above says: name what the app's modules import in optimizeDeps.include, as basis:test-dependencies (packages/ui/src/preset/test-dependencies.ts) does",
      );
    }
    git(work, "checkout", "--", ".");
    git(work, "clean", "--force", "--quiet", "--", "src", "fixtures");
  },
};

export { firstImportsStage };
