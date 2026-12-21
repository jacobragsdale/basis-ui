/* The TypeScript samples of the README and of the analytics guide compile, as an app that copied each of them would:
 * each guide's are written to an app folder in packages/showcase, whose dependencies are an app's, with a small
 * generated client behind `#api/client.ts`. Parallax is read from its sources, so this needs no build of it. */

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { afterAll, describe, expect, test } from "vite-plus/test";

const packages = path.resolve(import.meta.dirname, "../..");
const folder = path.join(packages, "showcase/.readme-samples");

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

/** What orval writes for the two operations the analytics guide's samples call. */
const analyticsClient: Readonly<Record<string, string>> = {
  "src/api/client.ts": `import { useMutation } from "@tanstack/react-query";
import type { UseMutationResult } from "@tanstack/react-query";
import type { LayoutFilter } from "@basis/ui/analytics";
export interface Position {
  position_id: string; ticker: string; fund: string; asset_class: string; long_short: string; tenor_bucket: string;
  quantity: number; market_value_usd: number; daily_pnl_usd: number; dv01_usd: number; duration: number; ytm: number;
}
type Close =
  | { position_ids: readonly string[] }
  | { except: readonly string[]; filters: readonly LayoutFilter[]; search: string };
export const getPositionsUrl = (): string => "/positions";
export function useClosePositions(): UseMutationResult<void, Error, { data: Close }> {
  return useMutation({ mutationFn: async () => {} });
}
`,
};

interface Guide {
  readonly readme: string;
  readonly app: string;
  /** What the samples import that an app has and the guide does not show. */
  readonly files: Readonly<Record<string, string>>;
  readonly paths?: Readonly<Record<string, readonly string[]>>;
}

const guides: readonly Guide[] = [
  { app: path.join(folder, "ui"), files: generated, readme: "ui/README.md" },
  {
    app: path.join(folder, "analytics"),
    files: analyticsClient,
    paths: { "@basis/ui/analytics": [path.join(packages, "parallax/src/index.ts")] },
    readme: "parallax/README.md",
  },
];

/** Each sample of a guide, under the path its first line names, or one of its own. A sample in a list is indented. */
function samples(readme: string): [string, string][] {
  const text = readFileSync(path.join(packages, readme), "utf8");
  return [...text.matchAll(/^ *```tsx?\n(?<code>[\s\S]*?)^ *```$/gmu)].map((match, index) => {
    const code = match.groups?.["code"] ?? "";
    const file = /^ *\/\/ (?<file>[\w./-]+\.tsx?)\b/u.exec(code)?.groups?.["file"];
    return [file ?? `src/sample-${String(index + 1)}.tsx`, code];
  });
}

function writeApp({ app, files, paths = {}, readme }: Guide): void {
  const written = {
    ...files,
    ...Object.fromEntries(samples(readme)),
    "package.json": JSON.stringify({ imports: { "#*": "./src/*" }, type: "module" }),
    "tsconfig.json": JSON.stringify({
      compilerOptions: { noEmit: true, noUnusedLocals: false, paths },
      extends: "@basis/ui/tsconfig.json",
      include: ["src", "vite.config.ts"],
    }),
  };
  for (const [file, text] of Object.entries(written)) {
    mkdirSync(path.dirname(path.join(app, file)), { recursive: true });
    writeFileSync(path.join(app, file), text);
  }
}

/** What the compiler says of the samples, one error a line, or nothing. */
function compilerErrors(app: string): string {
  try {
    return execFileSync(path.join(packages, "showcase/node_modules/.bin/tsc"), ["-p", app], {
      cwd: app,
      encoding: "utf8",
    });
  } catch (error) {
    return error instanceof Error && "stdout" in error ? String(error.stdout) : String(error);
  }
}

rmSync(folder, { force: true, recursive: true });
afterAll(() => {
  rmSync(folder, { force: true, recursive: true });
});

describe.each(guides)("$readme", (guide) => {
  test("each sample has a file of its own", () => {
    const files = samples(guide.readme).map(([file]) => file);
    expect(files.length).toBeGreaterThan(5);
    expect(new Set(files).size).toBe(files.length);
  });

  test("the samples compile in an app", () => {
    writeApp(guide);
    expect(compilerErrors(guide.app)).toBe("");
  });
});
