/* React's APIs that React 19 and the React Compiler made obsolete, which a probe of old React idioms found passing an
 * app's lint on 2026-12-05: forwardRef, memo, useMemo, useCallback, useContext, React imported whole, and
 * <Ctx.Provider>. Each fails now with one line that starts with ERROR and names its React 19 form, held here by its
 * exact text, imported, re-exported or read off React; the forms it names pass the whole lint; and Base UI's
 * <Tooltip.Provider>, a component, passes by where its name is imported from. The probe runs `vp lint` in
 * packages/consumer, the app configured exactly as the README says. */

import { mkdirSync, rmSync, writeFileSync } from "node:fs";

import { afterAll, describe, expect, test } from "vite-plus/test";

import { consumer, findingsIn, lintDiagnostics } from "./lint-probe.ts";

const probeFolder = new URL(".lint-probe-react/", consumer);

const obsolete = `import React from "react";
import * as Whole from "react";
import { forwardRef } from "react";
import { memo } from "react";
import { useCallback } from "react";
import { useContext } from "react";
import { useMemo as remember } from "react";
import { default as Renamed } from "react";
import { createContext } from "react";
import type { ComponentProps, ReactElement } from "react";

const Theme = createContext("light");
const Toast = createContext("");
const Contexts = { Theme };

function Plain(): ReactElement {
  return <p>{useContext(Theme)}</p>;
}

const Remembered = memo(Plain);
const NameInput = forwardRef<HTMLInputElement, ComponentProps<"input">>((props, ref) => (
  <input ref={ref} {...props} />
));
const fromReact = [React.memo(Plain), React.forwardRef(() => null), Renamed.useContext(Theme)];
const fromWhole = [Whole.useMemo(() => 1, []), Whole["useCallback"](() => 1, [])];

function Page(): ReactElement {
  const rows = remember(() => [1, 2], []);
  const open = useCallback(() => rows, [rows]);
  return (
    <Theme.Provider value="dark">
      <Contexts.Theme.Provider value="light">
        <Toast.Provider value="saved">
          <Remembered />
          <NameInput onFocus={open} />
        </Toast.Provider>
      </Contexts.Theme.Provider>
    </Theme.Provider>
  );
}

export { Page, fromReact, fromWhole };
export { useCallback as remembered } from "react";
export * as Again from "react";
`;

// React's global, which @types/react declares, read with no import at all.
const global = `const remembered = React.useMemo(() => [1, 2], []);

export { remembered };
`;

// Base UI's Tooltip.Provider is a component, not a context: its name is imported from Base UI.
const baseUi = `import { Tooltip } from "@base-ui/react/tooltip";
import type { ReactElement } from "react";

function Tips(): ReactElement {
  return <Tooltip.Provider delay={0}>tips</Tooltip.Provider>;
}

export { Tips };
`;

// Each of React 19's forms the messages name, which pass the whole lint.
const modern = `import { createContext, use, useState } from "react";
import type { ComponentProps, ReactElement } from "react";

const Theme = createContext("light");

function NameInput({ ref, ...props }: ComponentProps<"input">): ReactElement {
  return <input ref={ref} {...props} />;
}

function Label(): ReactElement {
  return <p>{use(Theme)}</p>;
}

function Page({ names }: { readonly names: readonly string[] }): ReactElement {
  const [seen] = useState(() => new Set<string>());
  const [count, setCount] = useState(0);
  const joined = names.join(", ");
  const open = (): void => {
    setCount(count + 1);
  };
  return (
    <Theme value="dark">
      <Label />
      <NameInput aria-label="Name" onFocus={open} />
      <p>
        {joined} {seen.size} {count}
      </p>
    </Theme>
  );
}

export { Page };
`;

rmSync(probeFolder, { force: true, recursive: true });
mkdirSync(probeFolder, { recursive: true });
writeFileSync(new URL("obsolete.tsx", probeFolder), obsolete);
writeFileSync(new URL("global.ts", probeFolder), global);
writeFileSync(new URL("base-ui.tsx", probeFolder), baseUi);
writeFileSync(new URL("modern.tsx", probeFolder), modern);
const found = lintDiagnostics(".lint-probe-react/obsolete.tsx");
const foundGlobal = lintDiagnostics(".lint-probe-react/global.ts");
const foundBaseUi = lintDiagnostics(".lint-probe-react/base-ui.tsx");
const foundModern = lintDiagnostics(".lint-probe-react/modern.tsx");

afterAll(() => {
  rmSync(probeFolder, { force: true, recursive: true });
});

const at = findingsIn(found, obsolete);
const rule = "basis(no-obsolete-react)";
const provider = "basis(no-context-provider)";

const compiler =
  "the React Compiler, which builds every basis-ui app, memoises each component and value itself";
const forwardRef =
  'ERROR forwardRef is obsolete in React 19, where ref is a prop of a function component: drop forwardRef and take ref with the other props, as function NameInput({ ref, ...props }: ComponentProps<"input">).';
const memo = `ERROR memo is obsolete, since ${compiler}: drop memo and declare the component as a plain function.`;
const useMemo = `ERROR useMemo is obsolete, since ${compiler}: drop it and compute the value in the component as it is, or, for a value made once for the component's life, write const [value] = useState(() => init()).`;
const useCallback = `ERROR useCallback is obsolete, since ${compiler}: drop it and declare the function in the component as it is.`;
const useContext =
  "ERROR useContext is obsolete in React 19, whose use reads a context, inside a condition too: read it with use(Ctx), imported from react.";
const whole =
  'ERROR React imported whole, as import React from "react" or import * as React from "react", is obsolete with React 19\'s JSX transform, and reaches the APIs the preset refuses, as React.memo: import the names used, as import { use, useState } from "react".';
const contextProvider = (context: string): string =>
  `ERROR <${context}.Provider> is obsolete in React 19, where a context is its own provider: render <${context} value={...}> instead.`;

describe("the preset's lint against React's obsolete APIs, imported from react", () => {
  test.each([
    ['import { forwardRef } from "react"', forwardRef],
    ['import { memo } from "react"', memo],
    ['import { useMemo as remember } from "react"', useMemo],
    ['import { useCallback } from "react"', useCallback],
    ['import { useContext } from "react"', useContext],
    ['import React from "react"', whole],
    ['import * as Whole from "react"', whole],
    ['import { default as Renamed } from "react"', whole],
  ])("refuses %s, naming React 19's form", (line, message) => {
    expect(at(rule, line)).toStrictEqual([message]);
  });

  test("refuses them re-exported, which would let another module import them", () => {
    expect(at(rule, "export { useCallback as remembered }")).toStrictEqual([useCallback]);
    expect(at(rule, 'export * as Again from "react"')).toStrictEqual([whole]);
  });

  test("lets the names React 19 keeps through, a type import among them", () => {
    expect(at(rule, 'import { createContext } from "react"')).toStrictEqual([]);
    expect(at(rule, "import type { ComponentProps, ReactElement }")).toStrictEqual([]);
  });
});

describe("the preset's lint against React's obsolete APIs read off React", () => {
  test("refuses React.memo and React.forwardRef, and useContext off a renamed default import", () => {
    expect(at(rule, "const fromReact")).toStrictEqual([memo, forwardRef, useContext]);
  });

  test("refuses them off a namespace import, by name or by a string key", () => {
    expect(at(rule, "const fromWhole")).toStrictEqual([useMemo, useCallback]);
  });

  test("refuses them off React's global, with no import to refuse", () => {
    expect(findingsIn(foundGlobal, global)(rule, "React.useMemo")).toStrictEqual([useMemo]);
  });
});

describe("the preset's lint against <Ctx.Provider>", () => {
  test("refuses a context's Provider, naming the context to render instead, at any depth", () => {
    expect(at(provider, "<Theme.Provider")).toStrictEqual([contextProvider("Theme")]);
    expect(at(provider, "<Contexts.Theme.Provider")).toStrictEqual([
      contextProvider("Contexts.Theme"),
    ]);
  });

  test("refuses one whose name is a Base UI part's, when the file declares it, and passes Base UI's own", () => {
    expect(at(provider, "<Toast.Provider")).toStrictEqual([contextProvider("Toast")]);
    expect(foundBaseUi.filter(({ code }) => code === provider)).toStrictEqual([]);
  });
});

describe("React 19's forms, which the messages name", () => {
  test("pass the whole lint: ref as a prop, use(Ctx), <Ctx value>, useState(() => init()) and plain functions", () => {
    expect(foundModern.map(({ code, message }) => `${code} ${message}`)).toStrictEqual([]);
  });
});
