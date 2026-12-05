/* What answers the requests of the pages `checkRoutes` opens, and what `fixtureBody` reads: the app's fixtures in
 * `fixtures/`, then orval's generated handlers, as the fixture-mode plugin makes them for `vp test`
 * (src/preset/fixture-mode.ts) and the setup file `basisTest()` adds leaves a loader of them (fixtures-setup.ts); the
 * values each fixture's path gives its operation's path parameters, from which a route's sample may come; and the
 * document's operations, which name what a generated handler answered. */

import type { RequestHandler } from "msw";

import { generatedHandlers } from "#fixtures/generated.ts";
import type { LoadedFixture } from "#fixtures/record.ts";

import { fixturesKey } from "./fixtures-key.ts";
import { isRecord, quoted } from "./page-report.ts";
import type { RouteOperation } from "./page-report.ts";
import type { SampleSources } from "./route-samples.ts";

/** What answers a route's requests, where its sample may come from, and the operations that name a generated answer. */
interface RouteSources extends SampleSources {
  readonly fixtures: readonly LoadedFixture[];
  readonly generated: readonly RequestHandler[];
  readonly operations?: readonly RouteOperation[];
}

type Loaded =
  | { readonly sources: RouteSources; readonly problems: readonly string[] }
  | { readonly missing: string };

/** The values each fixture's path gives its parameters, as the plugin's module holds them, each a string. */
function parametersOf(value: unknown): Readonly<Record<string, Readonly<Record<string, string>>>> {
  if (!isRecord(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).map(([file, values]) => [
      file,
      Object.fromEntries(
        Object.entries(isRecord(values) ? values : {}).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string",
        ),
      ),
    ]),
  );
}

/** The operations the plugin's module holds, each with a string id, method and template. */
function operationsOf(value: unknown): readonly RouteOperation[] {
  return (Array.isArray(value) ? value : []).flatMap((item: unknown) => {
    if (!isRecord(item)) {
      return [];
    }
    const { id, method, template } = item;
    return typeof id === "string" && typeof method === "string" && typeof template === "string"
      ? [{ id, method, template }]
      : [];
  });
}

/** The fixtures, problems and generated handlers the plugin's module holds. */
async function sourcesIn(module: unknown): Promise<Loaded> {
  if (!isRecord(module)) {
    throw new TypeError("its fixtures module is not the one the fixture-mode plugin makes");
  }
  const { fixtures, parameters, problems, generated, operations } = module;
  if (!Array.isArray(fixtures) || !Array.isArray(problems) || typeof generated !== "function") {
    throw new TypeError("its fixtures module is not the one the fixture-mode plugin makes");
  }
  const handlers: unknown = await Reflect.apply(generated, undefined, []);
  return {
    problems: problems.map(String),
    sources: {
      // The plugin's module holds what loadFixtureFiles gave, so its fixtures are fixture mode's own.
      fixtures: fixtures.filter((fixture): fixture is LoadedFixture => isRecord(fixture)),
      generated: generatedHandlers(isRecord(handlers) ? handlers : {}),
      operations: operationsOf(operations),
      parameters: parametersOf(parameters),
    },
  };
}

/** Who asks for the fixtures, and what for, as the lines that say there are none name them. */
interface Asker {
  readonly name: string;
  readonly purpose: string;
}

const routeChecks: Asker = { name: "checkRoutes", purpose: "to answer the routes with" };

/** The app's fixtures and generated handlers, and what is wrong with them; or the line that says why there are
 * none, naming `asker`: `checkRoutes`, unless another helper reads them. */
async function loadSources(asker: Asker = routeChecks): Promise<Loaded> {
  const loader: unknown = Reflect.get(globalThis, fixturesKey);
  if (typeof loader !== "function") {
    return {
      missing: `ERROR ${asker.name} found no fixtures ${asker.purpose}, since this test run has not the setup basisTest() adds: write test: await basisTest() in vite.config.ts, beside plugins: basisPlugins(), as @basis/ui's README shows.`,
    };
  }
  try {
    return await sourcesIn(await Reflect.apply(loader, undefined, []));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return {
      missing: `ERROR ${asker.name} could not load the app's fixtures (${quoted(reason)}): write plugins: basisPlugins() in vite.config.ts, as @basis/ui's README shows, whose fixture-mode plugin makes them.`,
    };
  }
}

export { loadSources };
export type { Asker, RouteSources };
