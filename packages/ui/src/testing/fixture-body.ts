/* `fixtureBody`: the body of one of the app's committed fixtures, read as fixture mode reads it
 * (src/fixtures/handlers.ts): its JSON, its `body_base64` bytes, or its `body_file`, which `vp dev` serves to the
 * browser's tests. A test hands it to the generated client's handler for the operation, as
 * `getPositionsMockHandler(await fixtureBody("positions.json"))`, so a page on an Arrow dataset is tested on the
 * fixture's rows with no decoding of its own. */

import { responseOf, servedBodyFiles } from "#fixtures/handlers.ts";
import type { BodyFiles } from "#fixtures/handlers.ts";
import { bodyFileOf } from "#fixtures/record.ts";
import type { LoadedFixture } from "#fixtures/record.ts";

import { loadSources } from "./fixture-sources.ts";

/** The folder the app's committed fixtures are in, from its root. */
const folder = "fixtures/";

/** The fixture `name` names: its file in `fixtures/`, as `positions.json`, or its path from the app's root. */
function fixtureNamed(fixtures: readonly LoadedFixture[], name: string): LoadedFixture | undefined {
  return fixtures.find(({ file }) => file === name || file === `${folder}${name}`);
}

/** The line a test fails with when no fixture has the name it gave. */
function unknownLine(fixtures: readonly LoadedFixture[], name: string): string {
  const names = fixtures.map(({ file }) => file.replace(folder, ""));
  const listed = names.length === 0 ? "which holds none" : `such as ${names.join(", ")}`;
  return `ERROR fixtureBody found no fixture ${name}: name a file in fixtures/ by its name, ${listed}.`;
}

/** Where a body file can be read: through `vp dev`, in Chromium, as `servedBodyFiles` reads it, or nowhere, in a Node
 * DOM, which no server serves. */
function bodyFilesHere(): BodyFiles | undefined {
  return "serviceWorker" in navigator ? servedBodyFiles("/") : undefined;
}

/** The body of the fixture `name` names among `fixtures`, its body file read through `bodyFiles`, as a Blob of its
 * media type. Throws an `ERROR` line when there is none to give. */
async function bodyOf(
  fixtures: readonly LoadedFixture[],
  name: string,
  bodyFiles: BodyFiles | undefined,
): Promise<Blob> {
  const fixture = fixtureNamed(fixtures, name);
  if (fixture === undefined) {
    throw new Error(unknownLine(fixtures, name));
  }
  if (bodyFiles === undefined && bodyFileOf(fixture) !== undefined) {
    throw new Error(
      `ERROR fixtureBody reads ${fixture.file}'s body_file only in Chromium, where vp dev serves it: name the test *.browser.test.ts, or *.browser.test.tsx if it holds JSX, or hold the body in the fixture as body_base64.`,
    );
  }
  const answer = await responseOf(fixture, bodyFiles ?? servedBodyFiles("/"));
  if (answer.problem !== undefined) {
    throw new Error(`ERROR ${answer.problem}`);
  }
  return answer.response.blob();
}

/** The body of one of the app's committed fixtures, by its file's name in `fixtures/`, as fixture mode answers with
 * it: an Arrow stream's bytes from `body_base64`, or from `body_file` in Chromium, as a Blob of the fixture's media
 * type. Give it to the generated client's handler for the operation, whose name is `get<Operation>MockHandler`, so a
 * test answers a dataset route with the fixture's rows in one line. `vp run fixtures show NAME` prints the rows it
 * holds, and sums a column by a group, to know what the page should show. It throws an `ERROR` line, saying what to
 * do, for a name no fixture has, for a body file outside Chromium, and for a test run without basisTest()'s setup.
 * @see mockApi
 * @example
 * ```ts
 * import { fixtureBody, mockApi, renderApp, screen } from "@basis/ui/testing";
 * import { expect, test } from "vite-plus/test";
 *
 * import { getPositionsMockHandler } from "#api/mocks.ts";
 * import { routeTree } from "#routes.ts";
 *
 * const api = await mockApi(getPositionsMockHandler(await fixtureBody("positions.json")));
 *
 * test("the risk page shows the desk's total", async () => {
 *   renderApp(routeTree, "/risk");
 *   expect(await screen.findByText("Rates")).toBeTruthy();
 *   api.reset();
 * });
 * ``` */
async function fixtureBody(name: string): Promise<Blob> {
  const loaded = await loadSources({ name: "fixtureBody", purpose: "to read" });
  if ("missing" in loaded) {
    throw new Error(loaded.missing);
  }
  return bodyOf(loaded.sources.fixtures, name, bodyFilesHere());
}

export { bodyOf, fixtureBody };
