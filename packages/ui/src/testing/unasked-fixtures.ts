/* The fixtures `checkRoutes` names once every route's test has run: each of a GET in `fixtures/` that no page asked
 * for as it opened, which may be left from a page that no longer asks, in a `WARNING` line that fails nothing. A
 * fixture of another method answers what a page sends when something is pressed, which no route's test does, so it is
 * never named; nor is one in `fixtures/generated/`, which a task of the app's own writes, many at a time, such as one
 * for each of 600 bonds, and which git does not hold. */

import type { LoadedFixture } from "#fixtures/record.ts";

import { warn } from "./warn.ts";

/** Where a task of the app's own writes fixtures, which the framework's `.gitignore` keeps out of git. */
const generatedFolder = "fixtures/generated/";

/** The warning line for each fixture of a GET that no page asked for, of those `fixtures/` holds outside
 * `fixtures/generated/`. */
function unaskedLines(
  fixtures: readonly LoadedFixture[],
  asked: ReadonlySet<string>,
): readonly string[] {
  return fixtures
    .filter(
      ({ file, record }) =>
        record.request.method === "GET" && !asked.has(file) && !file.startsWith(generatedFolder),
    )
    .map(
      ({ file, record }) =>
        `WARNING ${file}: no route's page asked for GET ${record.request.path} as it opened: delete it if no test asks for it either, or keep it for the test that does.`,
    );
}

/** Prints the fixtures of a GET that no page asked for, once every route's test has run: a run of some, as `vp test -t`
 * makes, would name fixtures the rest ask for. */
async function warnUnasked(
  fixtures: readonly LoadedFixture[],
  {
    asked,
    opened,
    planned,
  }: { readonly asked: ReadonlySet<string>; readonly opened: number; readonly planned: number },
): Promise<void> {
  return warn(opened === planned ? unaskedLines(fixtures, asked) : []);
}

export { unaskedLines, warnUnasked };
