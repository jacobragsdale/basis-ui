/* `vp run budget`'s budgets and verdict, without a browser, so that tests can check them. An app gives each route a
 * budget in its `vite.config.ts`, as `basisPreset({ budget: { "/": { css: 30, js: 180 } } })`: the kilobytes of
 * JavaScript and of CSS, gzipped, that opening the route may load. The preset passes them to the task as arguments,
 * one a route, such as `/=180,25`. */

/** What a route may load, in kilobytes (1,000 bytes) gzipped, as `vp build` reports them. */
interface RouteBudget {
  readonly js: number;
  readonly css: number;
  /** WebAssembly in gzipped kB. Each route opts in explicitly. */
  readonly wasm?: number;
}

type AssetKind = "css" | "js" | "wasm";

/** Each route's budget, by its path, such as `/` or `/bonds/US91282CRF04`. */
type Budget = Readonly<Record<string, RouteBudget>>;

/** A file of the build a route loaded: its path in `dist/`, `/`-separated, as `assets/index-BH3Vat0m.js`, and its
 * size gzipped, in bytes. */
interface LoadedFile {
  readonly file: string;
  readonly bytes: number;
}

/** What opening a route loaded, in bytes gzipped, and each file of it. */
interface RouteWeight {
  readonly route: string;
  readonly js: number;
  readonly css: number;
  readonly wasm?: number;
  readonly files: readonly LoadedFile[];
}

/** What a route loaded when it last passed its budget: each file's size by its name without the build's hash, as
 * `assets/index-*.js`, so a file of the same code in another build is the same file. */
interface PassedWeight {
  /** When it was weighed, as an ISO 8601 time. */
  readonly at: string;
  readonly files: Readonly<Record<string, number>>;
}

/** What the budget's lines read besides the weights: each route's last pass, by route, and the build's entry scripts,
 * which every route loads, by their path in `dist/`. */
interface BudgetHistory {
  readonly passed: Readonly<Record<string, PassedWeight>>;
  readonly entries: readonly string[];
}

const bytesPerKilobyte = 1000;

/** Bytes as kilobytes with one decimal, as `vp build` prints them. */
function shown(bytes: number): string {
  return (bytes / bytesPerKilobyte).toFixed(1);
}

/** A built file's name without the hash the build gives it, as `assets/index-*.js` for `assets/index-BH3Vat0m.js`. */
function unhashed(file: string): string {
  return file.replace(/-[\w-]{8}(?=\.(?:m?js|css|wasm)$)/u, "-*");
}

/** Whether a built file is JavaScript, CSS or WebAssembly. */
function kindOf(file: string): AssetKind | undefined {
  if (/\.m?js$/u.test(file)) {
    return "js";
  }
  if (file.endsWith(".wasm")) {
    return "wasm";
  }
  return file.endsWith(".css") ? "css" : undefined;
}

/** The sizes of a route's files of one kind, by their names without the hash; two files of one name add up. */
function byName(files: readonly LoadedFile[]): Readonly<Record<string, number>> {
  const sizes: Record<string, number> = {};
  for (const { file, bytes } of files) {
    const name = unhashed(file);
    sizes[name] = (sizes[name] ?? 0) + bytes;
  }
  return sizes;
}

/** What a route loaded, as its last pass records it. */
function passedWeight(weight: RouteWeight, at: Date): PassedWeight {
  return { at: at.toISOString(), files: byName(weight.files) };
}

/** The most files a line names, so that it stays one line a person reads. */
const namedAtMost = 3;
/** The least change in bytes worth naming, 0.1 kB as the lines show it. */
const leastChange = 100;

/** "a, b and c". */
function listed(items: readonly string[]): string {
  return items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1) ?? ""}`;
}

/** The largest files of `kind` the route loaded, each with its size, the entry named as such. */
function largest(weight: RouteWeight, kind: AssetKind, entries: readonly string[]): string {
  const files = weight.files
    .filter(({ file }) => kindOf(file) === kind)
    .toSorted((left, right) => right.bytes - left.bytes)
    .slice(0, namedAtMost)
    .map(({ file, bytes }) => {
      const entry = entries.includes(file) ? " (the entry, which every route loads)" : "";
      return `${file} ${shown(bytes)} kB${entry}`;
    });
  return `its largest ${{ js: "scripts", css: "stylesheets", wasm: "WebAssembly modules" }[kind]} are ${listed(files)}`;
}

/** What grew of `kind` since the route last passed: each file that grew or is new, most first, and whether the entry
 * is among them; or nothing when the route has not passed before, or nothing grew. */
function grown(
  weight: RouteWeight,
  kind: AssetKind,
  history: BudgetHistory,
): { readonly text: string; readonly entry: boolean } | undefined {
  const before = history.passed[weight.route];
  if (before === undefined) {
    return undefined;
  }
  const entryNames = new Set(history.entries.map((file) => unhashed(file)));
  const now = byName(weight.files.filter(({ file }) => kindOf(file) === kind));
  const changes = Object.entries(now)
    .map(([name, bytes]) => ({ change: bytes - (before.files[name] ?? 0), name }))
    .filter(({ change }) => change >= leastChange)
    .toSorted((left, right) => right.change - left.change);
  if (changes.length === 0) {
    return undefined;
  }
  const named = changes.slice(0, namedAtMost).map(({ name, change }) => {
    const isNew = before.files[name] === undefined;
    return `${name} ${isNew ? "is new at" : "grew"} ${shown(change)} kB`;
  });
  return {
    entry: changes.some(({ name }) => entryNames.has(name)),
    text: `since it last passed, on ${before.at.slice(0, "YYYY-MM-DD".length)}, ${listed(named)}`,
  };
}

/** The fix of a route over its budget: when the entry grew, what moves code into it; else a lazy import. */
function overFix(entryGrew: boolean): string {
  return entryGrew
    ? "move each value import out of src/routes.ts and the modules it imports, as a filter's options read from the generated client, which puts code in the entry that a lazy page would load only when it opens, or raise the route's budget in vite.config.ts if the page needs it all."
    : "load what the page does not show at first through a lazy import, or raise the route's budget in vite.config.ts if the page needs it all.";
}

/** Unlisted routes inherit the largest JS and CSS budgets. WebAssembly always requires an explicit allowance. */
function largestBudget(budget: Budget): RouteBudget {
  const budgets = Object.values(budget);
  return {
    css: Math.max(...budgets.map(({ css }) => css)),
    js: Math.max(...budgets.map(({ js }) => js)),
  };
}

/** A route's budget, and whether it is its own. */
function budgetFor(
  route: string,
  budget: Budget,
): { readonly given: RouteBudget; readonly own: boolean } {
  const own = budget[route];
  return own === undefined
    ? { given: largestBudget(budget), own: false }
    : { given: own, own: true };
}

/** Kilobytes rounded up to the next ten above `bytes` and a twentieth more, as a budget to give. */
function roundedUp(bytes: number): number {
  const step = 10;
  const margin = 1.05;
  return Math.ceil((bytes * margin) / bytesPerKilobyte / step) * step;
}

/** A route over its budget in one kind: what it loaded, the kind, the budget it is held to, and the history. */
interface Over {
  readonly weight: RouteWeight;
  readonly kind: AssetKind;
  readonly held: { readonly given: RouteBudget; readonly own: boolean };
  readonly history: BudgetHistory;
}

function unlistedRoute(
  route: string,
  loads: string,
  { kind, given }: { readonly kind: AssetKind; readonly given: RouteBudget },
): string {
  if (kind === "wasm") {
    return `${route} ${loads} without an explicit WebAssembly budget`;
  }
  return `${route} has no budget of its own and ${loads}, over the app's largest, ${String(given[kind])} kB, which holds such a route`;
}

/** The `ERROR` line of a route over its budget in `kind`. */
function overLine({ weight, kind, held: { given, own }, history }: Over): string {
  const what = { js: "JavaScript", css: "CSS", wasm: "WebAssembly" }[kind];
  const loads = `loads ${shown(weight[kind] ?? 0)} kB of ${what} gzipped`;
  const opening = own
    ? `${weight.route} ${loads}, over its budget of ${String(given[kind] ?? 0)} kB`
    : unlistedRoute(weight.route, loads, { kind, given });
  const change = grown(weight, kind, history);
  const parts = [opening, largest(weight, kind, history.entries), change?.text].filter(
    (part) => part !== undefined,
  );
  if (!own) {
    const wasm = kind === "wasm" ? `, wasm: ${String(roundedUp(weight.wasm ?? 0))}` : "";
    const line = `"${weight.route}": { css: ${String(roundedUp(weight.css))}, js: ${String(roundedUp(weight.js))}${wasm} }`;
    return `ERROR ${parts.join("; ")}: give it a budget in vite.config.ts, as ${line}, if the page needs it all, or load what it does not show at first through a lazy import.`;
  }
  return `ERROR ${parts.join("; ")}: ${overFix(change?.entry ?? false)}`;
}

/** The lines for one route: its weight against its budget, or an `ERROR` line for each kind it loads too much of. */
function routeLines(
  weight: RouteWeight,
  budget: Budget,
  { history, width }: { readonly history: BudgetHistory; readonly width: number },
): string[] {
  const held = budgetFor(weight.route, budget);
  const over = (["js", "css", "wasm"] as const).filter(
    (kind) => (weight[kind] ?? 0) > (held.given[kind] ?? 0) * bytesPerKilobyte,
  );
  if (over.length === 0) {
    const wasm =
      held.given.wasm === undefined
        ? ""
        : `, WASM ${shown(weight.wasm ?? 0)} of ${String(held.given.wasm)} kB`;
    const whose = held.own ? "" : ", by the app's largest budget, as it has none of its own";
    return [
      `${weight.route.padEnd(width)}  JS ${shown(weight.js)} of ${String(held.given.js)} kB, CSS ${shown(weight.css)} of ${String(held.given.css)} kB${wasm}, gzipped${whose}`,
    ];
  }
  return over.map((kind) => overLine({ held, history, kind, weight }));
}

const noHistory: BudgetHistory = { entries: [], passed: {} };

/** Whether a route's lines hold an `ERROR` line. */
function failed({ lines }: { readonly lines: readonly string[] }): boolean {
  return lines.some((line) => line.startsWith("ERROR"));
}

/** One line a route, in the order weighed, whether any route is over its budget, and the routes that passed, whose
 * weights are recorded as their last pass. A route the budget does not name is held to the largest it gives. */
function verdict(
  weights: readonly RouteWeight[],
  budget: Budget,
  history: BudgetHistory = noHistory,
): {
  readonly lines: readonly string[];
  readonly over: boolean;
  readonly passed: readonly RouteWeight[];
} {
  const width = Math.max(...weights.map(({ route }) => route.length));
  const judged = weights.map((weight) => ({
    lines: routeLines(weight, budget, { history, width }),
    weight,
  }));
  return {
    lines: judged.flatMap(({ lines }) => lines),
    over: judged.some((route) => failed(route)),
    passed: judged.filter((route) => !failed(route)).map(({ weight }) => weight),
  };
}

export { budgetArgs, budgetOf } from "./budget-args.ts";
export { kindOf, passedWeight, unhashed, verdict };
export type {
  AssetKind,
  Budget,
  BudgetHistory,
  LoadedFile,
  PassedWeight,
  RouteBudget,
  RouteWeight,
};
