/* `vp run new`, a page made from an operation in the app's `openapi.json`:
 *
 *   vp run new table NAME --operation ID   a DataTable of the rows a GET answers, a column for each field
 *   vp run new page NAME --operation ID    a card of the fields a GET answers, a detail view
 *   vp run new form NAME --operation ID    a form for the body an operation takes, sent with its mutation
 *
 * Each writes four things: the page, `src/pages/NAME.tsx`; its test beside it; a fixture whose body the schema
 * accepts, `fixtures/NAME.json`, unless a fixture of the operation's success is there already, whose path the page
 * then opens at (scaffold-fixtures.ts); and the route, `/NAME` with a segment for each path parameter or the path
 * `--path` gives, in `src/routes.ts`. Then it prints the commands to run next. It never overwrites a file unless
 * `--force` says to. Every failure is one ERROR line that ends with its fix. */

import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";

import { camel, operationNamed, pascal, readApi } from "./api-operations.ts";
import type { ApiDocument, ApiOperation } from "./api-operations.ts";
import { appDependencies } from "./installed.ts";
import { parameterValue } from "./fixture-new.ts";
import { parameterKind } from "./scaffold-code.ts";
import { fieldsOf } from "./scaffold-fields.ts";
import { formatFiles, writeNew } from "./scaffold-files.ts";
import type { NewFile } from "./scaffold-files.ts";
import {
  matchBodies,
  ownFixtures,
  refusalOf,
  refusalsToMatch,
  successOf,
  successesOf,
} from "./scaffold-fixtures.ts";
import { formPage } from "./scaffold-form.ts";
import { filesOf } from "./scaffold-plan.ts";
import type { Scaffold, ScaffoldKind } from "./scaffold-plan.ts";
import { openPathOf, routePathOf, routesFile, withRoute } from "./scaffold-route.ts";
import { checkCallable, modelOf, shapeOf } from "./scaffold-shape.ts";
import { formTest } from "./scaffold-form-test.ts";
import { viewTest } from "./scaffold-tests.ts";
import { detailPage, tablePage } from "./scaffold-view.ts";
import { wordsOf } from "./schema-example.ts";
import { readArgs } from "./task-args.ts";
import type { TaskSpec } from "./task-args.ts";
import { TaskError } from "./task-error.ts";

const usage =
  "run vp run new page|table|form NAME --operation ID, such as vp run new table positions --operation list_positions, with --path for a route other than /NAME, quoted for the shell, as --path '/bonds/$cusip', and --force to replace the files it would write";

const pages: Readonly<Record<ScaffoldKind, (scaffold: Scaffold) => string>> = {
  form: formPage,
  page: detailPage,
  table: tablePage,
};

interface NewArgs {
  readonly kind: ScaffoldKind;
  readonly name: string;
  readonly operation: string;
  readonly force: boolean;
  /** The route's path `--path` gives, as `/bonds/$cusip`, else `/NAME` with a segment for each path parameter. */
  readonly path: string | undefined;
}

function isKind(kind: string): kind is ScaffoldKind {
  return kind in pages;
}

const needsOperation = `ERROR vp run new needs the operation the page calls, as --operation ID: ${usage}.`;

const spec: TaskSpec = {
  flags: {
    force: {},
    operation: { missing: needsOperation, value: true },
    path: {
      missing: `ERROR --path needs the route's path, as --path '/bonds/$cusip': ${usage}.`,
      value: true,
    },
  },
  most: 2,
  task: "vp run new",
  usage,
};

function argsOf(args: readonly string[]): NewArgs {
  const read = readArgs(args, spec);
  const [kind = "", name = ""] = read.positionals;
  if (!isKind(kind)) {
    throw new TaskError(
      `ERROR vp run new makes a page, a table or a form, ${kind === "" ? "and was given none" : `not ${kind}`}: ${usage}.`,
    );
  }
  if (!/^[a-z][\da-z]*(?:-[\da-z]+)*$/u.test(name)) {
    throw new TaskError(
      `ERROR ${name === "" ? "the page has no name" : `${name} is not a page name vp run new takes`}: name it in lower case, with hyphens between words, such as trade-blotter, and ${usage}.`,
    );
  }
  const operation = read.values("operation").at(-1);
  if (operation === undefined) {
    throw new TaskError(needsOperation);
  }
  return { force: read.has("force"), kind, name, operation, path: read.values("path").at(-1) };
}

/** The operation's path parameters, as the route names them and the API declares them, each with the value a fixture
 * of the operation gives it, else one its schema accepts. */
function pathParameters(
  api: ApiDocument,
  operation: ApiOperation,
  values: Readonly<Record<string, string>>,
): Scaffold["parameters"] {
  return operation.parameters
    .filter((parameter) => parameter.in === "path")
    .map((parameter) => {
      const declared = parameterKind(api.document, parameter);
      return {
        kind: declared.kind,
        name: parameter.name,
        options: declared.options,
        value: values[parameter.name] ?? parameterValue(api, parameter, false),
        variable: camel(parameter.name),
      };
    });
}

/** The fixtures a scaffold reads: its fixture of success, the values that gives the path parameters, and a form's
 * refusal. */
function fixturesOf(
  root: string,
  api: ApiDocument,
  { kind, name, operation }: Pick<Scaffold, "kind" | "name" | "operation">,
): Pick<Scaffold, "fixture" | "parameters" | "refusal"> {
  const own = ownFixtures(root, api, { file: filesOf({ name }).fixture, operation });
  const success = successOf(api, operation, own);
  return {
    fixture: success.fixture,
    parameters: pathParameters(api, operation, success.values),
    refusal: kind === "form" ? refusalOf(api, operation, own) : undefined,
  };
}

function planOf(root: string, api: ApiDocument, options: NewArgs): Scaffold {
  const { kind, name, operation: id } = options;
  const operation = operationNamed(api, id);
  const reading = { api, kind, operation };
  const shape = shapeOf(reading);
  checkCallable(reading, shape);
  const { fixture, parameters, refusal } = fixturesOf(root, api, { kind, name, operation });
  const routePath = routePathOf(options.path, { name, operation, parameters });
  const cased = pascal(operation.id);
  return {
    client: { call: camel(operation.id), handler: `get${cased}MockHandler`, hook: `use${cased}` },
    component: `${pascal(name)}Page`,
    document: api.document,
    fields: fieldsOf(api.document, shape),
    fixture,
    kind,
    model: modelOf(reading, shape),
    name,
    openPath: openPathOf(routePath, parameters),
    operation,
    parameters,
    refusal,
    routePath,
    title: wordsOf(name),
  };
}

/** The routes file as it is, or a failure for an app with none. */
function routesText(root: string): string {
  try {
    return readFileSync(path.join(root, routesFile), "utf8");
  } catch {
    throw new TaskError(
      `ERROR ${routesFile} is missing, and vp run new adds the page's route to it: run vp run new in the app's root, which holds ${routesFile}.`,
    );
  }
}

/** What the fixtures in `fixtures/` did to what vp run new wrote: those that answer its request with success already,
 * so it wrote none, and the refusals it gave a `request.body_match`. */
interface FixturesSeen {
  readonly others: readonly string[];
  readonly matched: readonly string[];
}

/** The lines that say which fixtures answer the request already, and which refusals now match their own body. */
function fixtureLines(scaffold: Scaffold, { others, matched }: FixturesSeen): readonly string[] {
  const { method, path: asked } = scaffold.fixture.request;
  const lines: string[] = [];
  if (others.length > 0) {
    lines.push(
      `${others.join(", ")} ${others.length === 1 ? "answers" : "answer"} ${method} ${asked} already, so vp run new wrote no fixture of its own.`,
    );
  }
  if (matched.length > 0) {
    lines.push(
      `Gave ${matched.join(" and ")} its request's body as request.body_match, so fixture mode answers that body with it and any other with ${filesOf(scaffold).fixture}.`,
    );
  }
  return lines;
}

/** What `vp run new` prints once it has written the files: what it wrote, and the commands to run next. */
function doneText(
  scaffold: Scaffold,
  written: readonly NewFile[],
  {
    hasForm,
    routed,
    seen,
  }: { readonly hasForm: boolean; readonly routed: boolean; readonly seen: FixturesSeen },
): string {
  const names = written.map(({ file }) => file);
  const last = names.pop() ?? "";
  const route = routed
    ? `, and added the route ${scaffold.routePath} to ${routesFile}`
    : `; ${routesFile} has its route already`;
  return [
    `Wrote ${names.length === 0 ? last : `${names.join(", ")} and ${last}`}${route}.`,
    ...fixtureLines(scaffold, seen),
    "Next, run:",
    ...(scaffold.kind === "form" && !hasForm ? ["  vp add @tanstack/react-form"] : []),
    "  vp run verify",
    `  vp run shot ${scaffold.openPath}`,
  ].join("\n");
}

/** The fixtures in `fixtures/` that answer the scaffold's request with success already, and, where there are none,
 * the refusals that need a `request.body_match` beside the fixture of success it writes. */
function fixturesSeen(root: string, scaffold: Scaffold): FixturesSeen {
  const own = filesOf(scaffold).fixture;
  const others = successesOf(root, scaffold, own);
  return { matched: others.length === 0 ? refusalsToMatch(root, scaffold, own) : [], others };
}

/** The files a scaffold writes: the page, its test, and its fixture unless another answers the same request. */
function newFiles(scaffold: Scaffold, others: readonly string[]): NewFile[] {
  const files = filesOf(scaffold);
  const test = scaffold.kind === "form" ? formTest(scaffold) : viewTest(scaffold);
  const fixture = {
    file: files.fixture,
    text: `${JSON.stringify(scaffold.fixture, undefined, 2)}\n`,
  };
  return [
    { file: files.page, text: pages[scaffold.kind](scaffold) },
    { file: files.test, text: test },
    ...(others.length === 0 ? [fixture] : []),
  ];
}

/** Writes the scaffold's files, gives the refusals their `body_match`, adds the route, and formats what it wrote. */
async function writeAll(
  root: string,
  {
    files,
    force,
    matched,
    routed,
  }: {
    readonly files: readonly NewFile[];
    readonly force: boolean;
    readonly matched: readonly string[];
    readonly routed: string | undefined;
  },
): Promise<void> {
  writeNew(root, files, { force, instead: "give the page another NAME", task: "vp run new" });
  matchBodies(root, matched);
  if (routed !== undefined) {
    await writeFile(path.join(root, routesFile), routed);
  }
  formatFiles(root, [
    ...files.map(({ file }) => file),
    ...matched,
    ...(routed === undefined ? [] : [routesFile]),
  ]);
}

/** `vp run new KIND NAME --operation ID [--path PATH] [--force]` in the app at `root`. */
async function newTask(root: string, args: readonly string[]): Promise<string> {
  const options = argsOf(args);
  const scaffold = planOf(root, readApi(root), options);
  const routed = withRoute(routesText(root), scaffold);
  const seen = fixturesSeen(root, scaffold);
  const files = newFiles(scaffold, seen.others);
  await writeAll(root, { files, force: options.force, matched: seen.matched, routed });
  return doneText(scaffold, files, {
    // A form's page imports TanStack Form, which an app made from a template older than the form scaffold lacks.
    hasForm: appDependencies(root).has("@tanstack/react-form"),
    routed: routed !== undefined,
    seen,
  });
}

export { newTask };
