/* The README's TypeScript samples compile, as an app that copied each of them would: written to one app folder in
 * packages/showcase, whose dependencies are an app's, with a small generated client behind `#api/client.ts`. */

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, expect, test } from "vite-plus/test";

const packages = path.resolve(import.meta.dirname, "../..");
const app = path.join(packages, "showcase/.readme-samples");

/** What orval writes for the two operations the samples call, with the types its hooks have. */
const generated: Readonly<Record<string, string>> = {
  "src/api/generated/client.msw.ts": `import { http, HttpResponse } from "msw";
import type { RequestHandlerOptions } from "msw";
import type { Desk } from "./model/index.ts";
export const getListDesksMockHandler = (desks?: Desk[], options?: RequestHandlerOptions) =>
  http.get("*/desks", () => HttpResponse.json(desks ?? []), options);
`,
  "src/api/generated/client.ts": `import { useMutation, useQuery } from "@tanstack/react-query";
import type { DataTag, QueryKey, UseMutationOptions, UseMutationResult, UseQueryResult } from "@tanstack/react-query";
import type { ApiError, Problem, ValidationProblem } from "@basis/ui";
import type { Desk, NewDesk } from "./model/index.ts";
type Failure = ApiError<Problem | ValidationProblem>;
type Listed = { data: Desk[]; status: 200; headers: Headers };
type Created = { data: Desk; status: 201; headers: Headers };
export function useListDesks(): UseQueryResult<Listed, Failure> & { queryKey: DataTag<QueryKey, Listed, Failure> } {
  const queryKey = ["desks"] as unknown as DataTag<QueryKey, Listed, Failure>;
  return { ...useQuery<Listed, Failure>({ queryKey }), queryKey };
}
export function useCreateDesk(options?: {
  mutation?: UseMutationOptions<Created, Failure, { data: NewDesk }>;
}): UseMutationResult<Created, Failure, { data: NewDesk }> {
  return useMutation<Created, Failure, { data: NewDesk }>({ ...options?.mutation });
}
`,
  "src/api/generated/model/index.ts": `export interface NewDesk { name: string }
export interface Desk extends NewDesk { id: string }
`,
  "src/pages/positions.tsx": `export function PositionsPage() { return null; }\n`,
  "src/router.ts": `import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routes.tsx";
export const router = createRouter({ routeTree });
declare module "@tanstack/react-router" { interface Register { router: typeof router } }
`,
  "src/styles.css": "",
};

/** Each sample of the README, under the path its first line names, or one of its own. */
function samples(): [string, string][] {
  const readme = readFileSync(path.join(packages, "ui/README.md"), "utf8");
  return [...readme.matchAll(/^```tsx?\n(?<code>[\s\S]*?)^```$/gmu)].map((match, index) => {
    const code = match.groups?.["code"] ?? "";
    const file = /^\/\/ (?<file>[\w./-]+\.tsx?)\b/u.exec(code)?.groups?.["file"];
    return [file ?? `src/sample-${String(index + 1)}.tsx`, code];
  });
}

const written = samples();

function writeApp(): void {
  const files = {
    ...generated,
    ...Object.fromEntries(written),
    "package.json": JSON.stringify({ imports: { "#*": "./src/*" }, type: "module" }),
    "tsconfig.json": JSON.stringify({
      compilerOptions: { noEmit: true, noUnusedLocals: false },
      extends: "@basis/ui/tsconfig.json",
      include: ["src", "vite.config.ts"],
    }),
  };
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(app, file)), { recursive: true });
    writeFileSync(path.join(app, file), text);
  }
}

/** What the compiler says of the samples, one error a line, or nothing. */
function compilerErrors(): string {
  try {
    return execFileSync(path.join(packages, "showcase/node_modules/.bin/tsc"), ["-p", app], {
      cwd: app,
      encoding: "utf8",
    });
  } catch (error) {
    return error instanceof Error && "stdout" in error ? String(error.stdout) : String(error);
  }
}

rmSync(app, { force: true, recursive: true });
afterAll(() => {
  rmSync(app, { force: true, recursive: true });
});

test("each sample has a file of its own", () => {
  expect(written.length).toBeGreaterThan(5);
  expect(new Set(written.map(([file]) => file)).size).toBe(written.length);
});

test("the README's samples compile in an app", () => {
  writeApp();
  expect(compilerErrors()).toBe("");
});
