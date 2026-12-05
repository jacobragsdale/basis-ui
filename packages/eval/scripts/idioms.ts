/* The React idioms that React 19 and the React Compiler make obsolete, counted in what an agent added to a trial's
 * app: the lines its diff against the trial's first commit adds to the app's own TypeScript under src/, read in the
 * files as the agent left them. Each file is parsed with oxc, which Vite+ ships, so a comment or a string never
 * counts, and a name counts only where it is React's: imported from "react", or a member of React's default or
 * namespace import. A finding counts when the line it starts on is one the diff adds. */

import { parseSync } from "vite-plus";

import { countedFile } from "./added-lines.ts";
import type { AddedLines } from "./added-lines.ts";
import { readsIndex } from "./index-keys.ts";
import { child, children, isNode, lineOf, nameOf, walk } from "./syntax.ts";
import type { Node } from "./syntax.ts";

/** The idioms counted, in the order a report lists them. */
const idiomKeys = [
  "forwardRef",
  "memo",
  "useMemo",
  "useCallback",
  "useContext",
  "providerElement",
  "defaultReactImport",
  "useEffectInPages",
  "useEffectElsewhere",
  "classComponent",
  "indexKey",
] as const;

type IdiomKey = (typeof idiomKeys)[number];

interface IdiomCount {
  readonly count: number;
  /** The files it was found in, from the app's folder. */
  readonly files: readonly string[];
}

/** Each idiom's count; `providerElement` also names the tags, since syntax cannot tell a context's provider from a
 * library component named `X.Provider`. `total` is every count added up, the effects in pages included, and
 * `unparsed` the files oxc could not parse, whose idioms go uncounted. */
type Idioms = Readonly<Record<Exclude<IdiomKey, "providerElement">, IdiomCount>> & {
  readonly providerElement: IdiomCount & { readonly tags: readonly string[] };
  readonly total: number;
  readonly unparsed: readonly string[];
};

interface Finding {
  readonly idiom: IdiomKey;
  readonly file: string;
  readonly tag?: string;
}

/** What a file imports from "react": each named import by its local name, and the names of a default or namespace
 * import. */
interface ReactBindings {
  readonly named: ReadonlyMap<string, string>;
  readonly namespaces: ReadonlySet<string>;
}

/** The file being read, and what has been found in it. */
interface FileScan {
  readonly file: string;
  readonly source: string;
  readonly added: ReadonlySet<number>;
  readonly bindings: ReactBindings;
  readonly findings: Finding[];
  /** React's functions the file calls, on any line. */
  readonly called: Set<string>;
}

/** React's functions counted where they are called, each by the idiom it is. */
const reactCalls: Readonly<Record<string, IdiomKey>> = {
  forwardRef: "forwardRef",
  memo: "memo",
  useCallback: "useCallback",
  useContext: "useContext",
  useEffect: "useEffectElsewhere",
  useMemo: "useMemo",
};
const classBases = new Set(["Component", "PureComponent"]);

function record(scan: FileScan, at: Node, finding: Omit<Finding, "file">): void {
  if (scan.added.has(lineOf(scan.source, at.start))) {
    scan.findings.push({ ...finding, file: scan.file });
  }
}

/** The value imports of "react" in a program; `import type` ones bring nothing to run. */
function reactImports(program: Node): readonly Node[] {
  return children(program, "body").filter(
    (statement) =>
      statement.type === "ImportDeclaration" &&
      nameOf(child(statement, "source")) === "react" &&
      statement["importKind"] !== "type",
  );
}

function bindingsOf(program: Node): ReactBindings {
  const specifiers = reactImports(program).flatMap((declaration) =>
    children(declaration, "specifiers"),
  );
  const named = specifiers.flatMap((specifier) => {
    const [local, imported] = [
      nameOf(child(specifier, "local")),
      nameOf(child(specifier, "imported")),
    ];
    const isValue = specifier.type === "ImportSpecifier" && specifier["importKind"] !== "type";
    return isValue && local !== undefined && imported !== undefined
      ? [[local, imported] as const]
      : [];
  });
  const namespaces = specifiers.flatMap((specifier) =>
    specifier.type === "ImportSpecifier" ? [] : [nameOf(child(specifier, "local")) ?? ""],
  );
  return { named: new Map(named), namespaces: new Set(namespaces) };
}

/** The name in React an expression stands for: `useMemo` for an imported `useMemo` or for `React.useMemo`. */
function reactName(node: Node | undefined, bindings: ReactBindings): string | undefined {
  if (node?.type === "Identifier") {
    return bindings.named.get(nameOf(node) ?? "");
  }
  const object = child(node, "object");
  const isMember = node?.type === "MemberExpression" && node["computed"] === false;
  return isMember && object?.type === "Identifier" && bindings.namespaces.has(nameOf(object) ?? "")
    ? nameOf(child(node, "property"))
    : undefined;
}

/** The idiom a call of React's `name` is, an effect counted by whether its file is a page's. */
function callIdiom(name: string, file: string): IdiomKey | undefined {
  const idiom = reactCalls[name];
  return idiom === "useEffectElsewhere" && file.startsWith("src/pages/")
    ? "useEffectInPages"
    : idiom;
}

function visitCall(node: Node, scan: FileScan): void {
  const callee = child(node, "callee");
  const name = reactName(callee, scan.bindings);
  const idiom = name === undefined ? undefined : callIdiom(name, scan.file);
  if (callee !== undefined && name !== undefined && idiom !== undefined) {
    scan.called.add(name);
    record(scan, callee, { idiom });
  }
}

function visitElement(node: Node, scan: FileScan): void {
  const name = child(node, "name");
  if (name?.type === "JSXMemberExpression" && nameOf(child(name, "property")) === "Provider") {
    record(scan, name, { idiom: "providerElement", tag: scan.source.slice(name.start, name.end) });
  }
}

function visitClass(node: Node, scan: FileScan): void {
  const base = child(node, "superClass");
  if (base !== undefined && classBases.has(reactName(base, scan.bindings) ?? "")) {
    record(scan, base, { idiom: "classComponent" });
  }
}

function visitAttribute(node: Node, ancestors: readonly Node[], scan: FileScan): void {
  const value = child(child(node, "value"), "expression");
  if (nameOf(child(node, "name")) !== "key" || value === undefined) {
    return;
  }
  if (readsIndex(value, ancestors)) {
    record(scan, node, { idiom: "indexKey" });
  }
}

/** The default and namespace imports of React, and a function imported from React that the file never calls, which
 * counts once as its import. */
function visitImports(program: Node, scan: FileScan): void {
  for (const specifier of reactImports(program).flatMap((one) => children(one, "specifiers"))) {
    const imported = nameOf(child(specifier, "imported"));
    const idiom = imported === undefined ? undefined : callIdiom(imported, scan.file);
    if (specifier.type !== "ImportSpecifier") {
      record(scan, specifier, { idiom: "defaultReactImport" });
    } else if (imported !== undefined && idiom !== undefined && !scan.called.has(imported)) {
      record(scan, specifier, { idiom });
    }
  }
}

function visitNode(node: Node, ancestors: readonly Node[], scan: FileScan): void {
  if (node.type === "CallExpression") {
    visitCall(node, scan);
  } else if (node.type === "JSXOpeningElement") {
    visitElement(node, scan);
  } else if (node.type === "ClassDeclaration" || node.type === "ClassExpression") {
    visitClass(node, scan);
  } else if (node.type === "JSXAttribute") {
    visitAttribute(node, ancestors, scan);
  }
}

/** The idioms on the added lines of one file, or `undefined` when oxc cannot parse it. */
function scanFile(
  file: string,
  source: string,
  added: ReadonlySet<number>,
): readonly Finding[] | undefined {
  const parsed = parseSync(file, source, { lang: file.endsWith(".tsx") ? "tsx" : "ts" });
  const program: unknown = parsed.program;
  if (parsed.errors.length > 0 || !isNode(program)) {
    return undefined;
  }
  const scan: FileScan = {
    added,
    bindings: bindingsOf(program),
    called: new Set(),
    file,
    findings: [],
    source,
  };
  walk(program, [], (node, ancestors) => {
    visitNode(node, ancestors, scan);
  });
  visitImports(program, scan);
  return scan.findings;
}

function distinct(values: readonly string[]): readonly string[] {
  return [...new Set(values)].toSorted();
}

function countOf(findings: readonly Finding[]): IdiomCount {
  return { count: findings.length, files: distinct(findings.map((finding) => finding.file)) };
}

function tallied(findings: readonly Finding[], unparsed: readonly string[]): Idioms {
  const of = (idiom: IdiomKey): readonly Finding[] =>
    findings.filter((finding) => finding.idiom === idiom);
  const providers = of("providerElement");
  return {
    classComponent: countOf(of("classComponent")),
    defaultReactImport: countOf(of("defaultReactImport")),
    forwardRef: countOf(of("forwardRef")),
    indexKey: countOf(of("indexKey")),
    memo: countOf(of("memo")),
    providerElement: {
      ...countOf(providers),
      tags: distinct(providers.map((finding) => finding.tag ?? "")),
    },
    total: findings.length,
    unparsed,
    useCallback: countOf(of("useCallback")),
    useContext: countOf(of("useContext")),
    useEffectElsewhere: countOf(of("useEffectElsewhere")),
    useEffectInPages: countOf(of("useEffectInPages")),
    useMemo: countOf(of("useMemo")),
  };
}

/** The idioms on the lines `added` names, in the app's own files as `read` gives them; a file `read` cannot give, one
 * the agent deleted, adds nothing. */
function countIdioms(added: AddedLines, read: (file: string) => string | undefined): Idioms {
  const findings: Finding[] = [];
  const unparsed: string[] = [];
  for (const [file, lines] of [...added].toSorted(([one], [other]) => one.localeCompare(other))) {
    const source = countedFile(file) && lines.size > 0 ? read(file) : undefined;
    const found = source === undefined ? [] : scanFile(file, source, lines);
    if (found === undefined) {
      unparsed.push(file);
    }
    findings.push(...(found ?? []));
  }
  return tallied(findings, unparsed);
}

export { countIdioms, idiomKeys };
export type { IdiomCount, IdiomKey, Idioms };
