// @vitest-environment happy-dom

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vite-plus/test";

import { Num, numberText } from "#index.ts";

afterEach(cleanup);

describe("numberText's signed", () => {
  test.each([
    { format: { signed: true }, name: "a gain takes a plus sign", text: "+0.25", value: 0.25 },
    { format: { signed: true }, name: "a loss keeps its minus", text: "-1,250.50", value: -1250.5 },
    { format: { signed: true }, name: "zero takes neither", text: "0", value: 0 },
    {
      format: { signed: true },
      name: "a value that rounds to zero takes neither",
      text: "0.00",
      value: -0.001,
    },
    {
      format: { negative: "parentheses", signed: true },
      name: "a loss in parentheses keeps them",
      text: "(12.50)",
      value: -12.5,
    },
    {
      format: { abbreviate: "M", signed: true },
      name: "an abbreviated gain",
      text: "+1.5M",
      value: 1_500_000,
    },
    { format: {}, name: "unsigned, a gain has no sign", text: "0.25", value: 0.25 },
  ] as const)("$name", ({ value, format, text }) => {
    expect(numberText(value, format)).toBe(text);
  });

  test("a missing value shows the formatter's null text, with no sign", () => {
    expect(numberText(null, { signed: true })).toBe("");
  });
});

describe("a whole number", () => {
  test("Num shows whole numbers without decimals and fractions with two", () => {
    render(
      <>
        <Num id="num" value={58} />
        <Num id="fraction" value={58.5} />
      </>,
    );
    expect(
      ["num", "fraction"].map((id) => document.querySelector(`#${id}`)?.textContent),
    ).toStrictEqual(["58", "58.50"]);
  });
});
