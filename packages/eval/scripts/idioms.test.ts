/* The obsolete React idioms grade counts in what an agent added (scripts/idioms.ts): each idiom on small literal
 * files and diffs, and the near misses that must not count. */

import { describe, expect, test } from "vite-plus/test";

import { addedLines } from "./added-lines.ts";
import { countIdioms, idiomKeys } from "./idioms.ts";
import type { Idioms } from "./idioms.ts";

/** A diff that adds each file whole, as git shows a new file. */
function newFiles(files: Readonly<Record<string, string>>): string {
  return Object.entries(files)
    .map(([file, source]) => {
      const lines = source.split("\n");
      const header = [
        `diff --git a/${file} b/${file}`,
        "new file mode 100644",
        "--- /dev/null",
        `+++ b/${file}`,
        `@@ -0,0 +1,${String(lines.length)} @@`,
      ];
      return `${header.join("\n")}\n${lines.map((line) => `+${line}`).join("\n")}`;
    })
    .join("\n");
}

/** The idioms of `files`, each added whole. */
function idiomsOf(files: Readonly<Record<string, string>>): Idioms {
  return countIdioms(addedLines(newFiles(files)), (file) => files[file]);
}

/** The idioms of `diff` over the final files `files`. */
function idiomsOfDiff(diff: string, files: Readonly<Record<string, string>>): Idioms {
  return countIdioms(addedLines(diff), (file) => files[file]);
}

const everyIdiom = `import React, { Component, PureComponent, createContext, forwardRef, memo, useCallback, useContext, useEffect, useMemo } from "react";

const Ctx = createContext(0);

const Input = forwardRef<HTMLInputElement>((props, ref) => <input ref={ref} {...props} />);
const Row = memo(function Row({ id }: { id: string }) {
  return <li>{id}</li>;
});
const Shown = React.memo(Row);

class Old extends Component {}
class Older extends React.PureComponent {}
class Oldest extends PureComponent {}

export function Page({ ids }: { ids: readonly string[] }) {
  const value = useContext(Ctx);
  const sorted = useMemo(() => ids.toSorted(), [ids]);
  const onClick = useCallback(() => value, [value]);
  useEffect(() => undefined, []);
  return (
    <Ctx.Provider value={value}>
      <ul onClick={onClick}>
        {sorted.map((id, index) => (
          <Row key={index} id={id} />
        ))}
      </ul>
    </Ctx.Provider>
  );
}
`;

describe("each idiom", () => {
  const found = idiomsOf({ "src/pages/page.tsx": everyIdiom });

  test("is counted where the agent added it", () => {
    const counts = Object.fromEntries(idiomKeys.map((idiom) => [idiom, found[idiom].count]));
    expect(counts).toStrictEqual({
      classComponent: 3,
      defaultReactImport: 1,
      forwardRef: 1,
      indexKey: 1,
      memo: 2,
      providerElement: 1,
      useCallback: 1,
      useContext: 1,
      useEffectElsewhere: 0,
      useEffectInPages: 1,
      useMemo: 1,
    });
    expect(found.providerElement.tags).toStrictEqual(["Ctx.Provider"]);
    expect([found.total, found.unparsed]).toStrictEqual([13, []]);
  });

  test("names the files it was found in", () => {
    expect(found.useMemo.files).toStrictEqual(["src/pages/page.tsx"]);
    expect(found.useCallback.files).toStrictEqual(["src/pages/page.tsx"]);
  });
});

describe("a near miss", () => {
  test("is not a name that holds an idiom's, nor one not from React", () => {
    const found = idiomsOf({
      "src/pages/near.tsx": `import { memo } from "./cache.ts";
import { useMemo } from "./hooks.ts";

const memoized = memo(1);
const forwardRefs = [memoized];
export const value = useMemo(forwardRefs);
`,
    });
    expect(found.total).toBe(0);
  });

  test("is not an idiom in a comment or a string", () => {
    const found = idiomsOf({
      "src/pages/said.tsx": `import { useState } from "react";

// useMemo(() => 1, []) and React.memo(Row) were here.
/* useEffect(() => undefined); <Ctx.Provider value={1}> */
export const said = "useCallback(() => 1, []) key={index}";
export const template = \`forwardRef(\${String(useState)})\`;
`,
    });
    expect(found.total).toBe(0);
  });

  test("is not on a line the diff removes or leaves as it was", () => {
    const final = `import { useMemo, useState } from "react";

export function Page() {
  const kept = useMemo(() => 1, []);
  const [shown] = useState(kept);
  return shown;
}
`;
    const diff = [
      "diff --git a/src/pages/page.tsx b/src/pages/page.tsx",
      "--- a/src/pages/page.tsx",
      "+++ b/src/pages/page.tsx",
      "@@ -3,4 +3,4 @@ export function Page() {",
      " export function Page() {",
      "   const kept = useMemo(() => 1, []);",
      "-  const [shown] = useState(useMemo(() => 2, []));",
      "+  const [shown] = useState(kept);",
      "   return shown;",
    ].join("\n");
    expect(idiomsOfDiff(diff, { "src/pages/page.tsx": final }).total).toBe(0);
  });

  test("is not a type-only import of React", () => {
    const found = idiomsOf({
      "src/pages/types.tsx": `import type * as React from "react";
import type { ReactNode } from "react";

export type Props = { readonly children: ReactNode; readonly style: React.CSSProperties };
`,
    });
    expect(found.defaultReactImport.count).toBe(0);
  });

  test("is not a key from the item, or from a first parameter named like an index", () => {
    const found = idiomsOf({
      "src/pages/keys.tsx": `export function List({ rows, ids }: { rows: { id: string }[]; ids: number[] }) {
  return (
    <>
      {rows.map((row, index) => <li key={row.id} title={String(index)} />)}
      {ids.map((i) => <li key={i} />)}
      {rows.filter((row, i) => i > 0).map((row) => <li key={row.id} />)}
    </>
  );
}
`,
    });
    expect(found.indexKey.count).toBe(0);
  });

  test("is not a class that extends a class of its own", () => {
    const found = idiomsOf({
      "src/model.ts": `class Base {}
export class Component extends Base {}
export class Derived extends Component {}
`,
    });
    expect(found.classComponent.count).toBe(0);
  });
});

describe("the default React import", () => {
  test("is counted in each of its forms", () => {
    const found = idiomsOf({
      "src/one.tsx": `import React from "react";\nexport const one = React;\n`,
      "src/three.tsx": `import * as React from "react";\nexport const three = React;\n`,
      "src/two.tsx": `import React, { useState } from "react";\nexport const two = [React, useState];\n`,
    });
    expect(found.defaultReactImport.count).toBe(3);
    expect(found.defaultReactImport.files).toStrictEqual([
      "src/one.tsx",
      "src/three.tsx",
      "src/two.tsx",
    ]);
  });
});

describe("forwardRef", () => {
  test("counts once for an import and its call, and once for an import it never calls", () => {
    const found = idiomsOf({
      "src/called.tsx": `import { forwardRef } from "react";\nexport const Input = forwardRef((props, ref) => <input ref={ref} />);\n`,
      "src/imported.ts": `import { forwardRef as wrap } from "react";\nexport const wrapper = wrap;\n`,
    });
    expect(found.forwardRef.count).toBe(2);
    expect(found.forwardRef.files).toStrictEqual(["src/called.tsx", "src/imported.ts"]);
  });
});

describe("an X.Provider element", () => {
  test("counts whatever X is, a library's component too, and names its tag", () => {
    const found = idiomsOf({
      "src/pages/tips.tsx": `import { Tooltip } from "@basis/ui";

export function Tips() {
  return (
    <Tooltip.Provider>
      <Tooltip.Provider delay={1} />
    </Tooltip.Provider>
  );
}
`,
    });
    expect(found.providerElement).toStrictEqual({
      count: 2,
      files: ["src/pages/tips.tsx"],
      tags: ["Tooltip.Provider"],
    });
  });
});

describe("the files counted", () => {
  test("leave out the generated client in src/api/ and files outside src/", () => {
    const hooks = `import { useMemo } from "react";\nexport const one = useMemo(() => 1, []);\n`;
    const found = idiomsOf({
      "src/api/client.ts": hooks,
      "src/routeTree.gen.ts": hooks,
      "tests/helper.ts": hooks,
      "vite.config.ts": hooks,
    });
    expect(found.total).toBe(0);
  });

  test("name a file that does not parse, whose idioms go uncounted", () => {
    const found = idiomsOf({
      "src/pages/broken.tsx": `import { useMemo } from "react";\nexport const x = <div>;\nuseMemo(1);\n`,
    });
    expect(found.unparsed).toStrictEqual(["src/pages/broken.tsx"]);
    expect(found.total).toBe(0);
  });
});

describe("useEffect", () => {
  test("is split between pages and the rest of src/", () => {
    const effect = `import { useEffect } from "react";\nexport function use() {\n  useEffect(() => undefined, []);\n}\n`;
    const found = idiomsOf({
      "src/hooks/use-thing.ts": effect,
      "src/pages/trades.tsx": `${effect}export function Again() {\n  useEffect(() => undefined);\n}\n`,
      "src/pages/trades/form.tsx": effect,
    });
    expect(found.useEffectInPages).toStrictEqual({
      count: 3,
      files: ["src/pages/trades.tsx", "src/pages/trades/form.tsx"],
    });
    expect(found.useEffectElsewhere).toStrictEqual({ count: 1, files: ["src/hooks/use-thing.ts"] });
  });
});

describe("array index keys", () => {
  test("are counted in a key that reads the index of map, flatMap or Array.from", () => {
    const found = idiomsOf({
      "src/pages/rows.tsx": `export function Rows({ rows }: { rows: string[][] }) {
  return (
    <>
      {rows.map((row, i) => <li key={\`row-\${String(i)}\`}>{row}</li>)}
      {rows.flatMap((row, at) => row.map((cell) => <b key={at}>{cell}</b>))}
      {Array.from(rows, (_row, n) => <i key={n} />)}
      {rows.map(function (row, index) { return <li key={index}>{row}</li>; })}
    </>
  );
}
`,
    });
    expect(found.indexKey.count).toBe(4);
  });
});
