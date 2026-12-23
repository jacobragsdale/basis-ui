/* `basis/no-raw-control`, judged as an app is linted: each raw control fails with the component to use, while a hidden
 * or file input and an `<a>` passed straight to `render` or `link` pass. */

import { mkdirSync, rmSync, writeFileSync } from "node:fs";

import { afterAll, expect, test } from "vite-plus/test";

import { consumer, findingsIn, lintDiagnostics } from "./lint-probe.ts";

const folder = new URL(".lint-probe-controls/", consumer);
const controls = `import { StatCard, TextLink } from "@basis/ui";

const kind = "text";
const shown = [
  <select key="a" aria-label="Book" />,
  <textarea key="b" aria-label="Note" />,
  <input key="c" aria-label="Name" />,
  <input key="d" type="checkbox" aria-label="Agree" />,
  <input key="e" type="number" aria-label="Face" />,
  <input key="f" type={kind} aria-label="Ticker" />,
  <input key="g" type="hidden" />,
  <input key="h" type="file" aria-label="Upload" />,
  <button key="i" type="button">Book</button>,
  <a key="j" href="https://example.com">Docs</a>,
  <TextLink key="k" render={<a href="https://example.com" />}>Docs</TextLink>,
  <StatCard key="l" label="Orders" value="3" link={<a href="#orders">Orders</a>} />,
];

export { shown };
`;

rmSync(folder, { force: true, recursive: true });
mkdirSync(folder, { recursive: true });
writeFileSync(new URL("controls.tsx", folder), controls);
const found = lintDiagnostics(".lint-probe-controls/controls.tsx");

afterAll(() => {
  rmSync(folder, { force: true, recursive: true });
});

/** What the rule says of the control on the line holding `text`. */
function said(text: string): string[] {
  return findingsIn(found, controls)("basis(no-raw-control)", text);
}

function use(component: string): string[] {
  return [
    `ERROR a raw control has none of the theme's look, focus ring or sizes: use ${component} from @basis/ui.`,
  ];
}

test("refuses a raw button, link, select, textarea and input, naming the component to use", () => {
  expect(said('key="a"')).toStrictEqual(
    use("NativeSelect with NativeSelectOption, or Combobox for a long list"),
  );
  expect(said('key="b"')).toStrictEqual(use("Textarea"));
  expect(said('key="c"')).toStrictEqual(use("Input"));
  expect(said('key="d"')).toStrictEqual(
    use("Checkbox, or Switch for a setting that takes effect at once"),
  );
  expect(said('key="e"')).toStrictEqual(use("AmountInput"));
  expect(said('key="f"')).toStrictEqual(use("Input"));
  expect(said('key="i"')).toStrictEqual(use("Button"));
  expect(said('key="j"')).toStrictEqual(use("TextLink or ButtonLink"));
});

test("passes a hidden and a file input, and an anchor inside a render or link prop", () => {
  expect(said('key="g"')).toStrictEqual([]);
  expect(said('key="h"')).toStrictEqual([]);
  expect(said('key="k"')).toStrictEqual([]);
  expect(said('key="l"')).toStrictEqual([]);
});
