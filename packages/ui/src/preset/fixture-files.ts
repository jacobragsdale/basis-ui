/* Reading an app's fixtures from disk, as `vp dev` does: the records in `.fixtures/`, then the synthetic responses in
 * `fixtures/`, each folder's files in the order of their names, every file checked as a fixture record and against the
 * app's `openapi.json`. Each problem is one `ERROR` line that ends with its fix. */

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { fixtureFolders, fixtureProblem, loadFixtureFiles } from "#fixtures/load.ts";
import { bodyFileOf } from "#fixtures/record.ts";
import type { FixtureSource, LoadedFixture } from "#fixtures/record.ts";

import { documentProblems, operationsOf, pathParameters } from "./fixture-document.ts";
import { filesUnder, readJson } from "./files.ts";
import { documentFile } from "./orval-options.ts";

interface ReadFixtures {
  readonly records: readonly LoadedFixture[];
  readonly fixtures: readonly LoadedFixture[];
  readonly problems: readonly string[];
}

/** Each `.json` file in `folder`, at any depth, by its name from the app's root, with `/` between its parts. */
function jsonFiles(root: string, folder: string): string[] {
  return filesUnder(root, folder).filter((file) => file.endsWith(".json"));
}

/** A line for each fixture whose `body_file` is not on disk. */
function missingBodyFiles(root: string, fixtures: readonly LoadedFixture[]): string[] {
  return fixtures.flatMap((fixture) => {
    const file = bodyFileOf(fixture);
    return file === undefined || existsSync(path.join(root, file))
      ? []
      : [
          `ERROR ${fixture.file}: its body_file names ${file}, which does not exist: write it, as the app's own task for its data says, or correct body_file.`,
        ];
  });
}

/** The fixtures of `source` in the app at `root`, and what is wrong with any of them. */
function readSource(
  root: string,
  source: FixtureSource,
): { readonly fixtures: readonly LoadedFixture[]; readonly problems: readonly string[] } {
  const parsed: Record<string, unknown> = {};
  const unreadable: string[] = [];
  for (const file of jsonFiles(root, fixtureFolders[source])) {
    try {
      parsed[file] = JSON.parse(readFileSync(path.join(root, file), "utf8"));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      unreadable.push(fixtureProblem(source, file, `is not JSON (${reason})`));
    }
  }
  const loaded = loadFixtureFiles(source, parsed);
  return {
    fixtures: loaded.fixtures,
    problems: [...unreadable, ...loaded.problems, ...missingBodyFiles(root, loaded.fixtures)],
  };
}

/** What is wrong with the fixtures by the app's `openapi.json`, if it has one. */
function problemsByDocument(root: string, fixtures: readonly LoadedFixture[]): string[] {
  const file = path.join(root, documentFile);
  if (!existsSync(file)) {
    return [];
  }
  const operations = operationsOf(readJson(file));
  if (operations === undefined) {
    return [
      `ERROR ${documentFile} is not an OpenAPI document, so no fixture can be checked against it: copy the API's document again with vp run client-pull.`,
    ];
  }
  return fixtures.flatMap((fixture) => documentProblems(fixture, operations));
}

/** The values each fixture's path gives its operation's path parameters, by the fixture's file, from the app's
 * `openapi.json`, so `checkRoutes` can open a route whose parameter shares a name with one. */
function fixtureParameters(
  root: string,
  fixtures: readonly LoadedFixture[],
): Readonly<Record<string, Readonly<Record<string, string>>>> {
  const file = path.join(root, documentFile);
  const operations = existsSync(file) ? operationsOf(readJson(file)) : undefined;
  if (operations === undefined) {
    return {};
  }
  return Object.fromEntries(
    fixtures.map((fixture) => [fixture.file, pathParameters(fixture, operations)]),
  );
}

/** Each operation in the app's `openapi.json`, as `checkRoutes` names the one a generated handler answered: its id,
 * method and path template. None when the app has no document. */
function fixtureOperations(
  root: string,
): readonly { readonly id: string; readonly method: string; readonly template: string }[] {
  const file = path.join(root, documentFile);
  const operations = existsSync(file) ? operationsOf(readJson(file)) : undefined;
  return [...(operations?.values() ?? [])].map(({ id, method, template }) => ({
    id,
    method,
    template,
  }));
}

/** The app's fixtures, records first unless `records` is false, and every problem with them. */
function readFixtures(
  root: string,
  { records = true }: { readonly records?: boolean } = {},
): ReadFixtures {
  const exported = records ? readSource(root, "record") : { fixtures: [], problems: [] };
  const synthetic = readSource(root, "fixture");
  return {
    fixtures: synthetic.fixtures,
    problems: [
      ...exported.problems,
      ...synthetic.problems,
      ...problemsByDocument(root, [...exported.fixtures, ...synthetic.fixtures]),
    ],
    records: exported.fixtures,
  };
}

export { fixtureOperations, fixtureParameters, readFixtures };
export type { ReadFixtures };
