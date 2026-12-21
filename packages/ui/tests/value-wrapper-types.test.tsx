/* The value wrappers' types: RadioGroup, Tabs, ToggleGroup and the menus' radio groups each take one value
 * type, so `value`, `defaultValue`, `onValueChange` and an item typed with it agree, where Base UI's own props take
 * any value. `vp check` type-checks this file, so each `@ts-expect-error` is an assertion that the line does not
 * compile; the tests themselves only build the elements. */

import { isValidElement } from "react";
import type { ReactElement } from "react";
import { describe, expect, expectTypeOf, test } from "vite-plus/test";

import { ContextMenuRadioGroup, ContextMenuRadioItem } from "#components/context-menu.tsx";
import { DropdownMenuRadioGroup, DropdownMenuRadioItem } from "#components/dropdown-menu-radio.tsx";
import { RadioGroup, RadioGroupItem } from "#components/radio-group.tsx";
import { Tabs, TabsContent, TabsTrigger } from "#components/tabs.tsx";
import { ToggleGroup, ToggleGroupItem } from "#components/toggle-group.tsx";

type Side = "buy" | "sell";
type Range = "1m" | "3m" | "1y";

/** A side, typed as a page's state is, not narrowed to the one it starts as. */
function chosenSide(): Side {
  return "buy";
}

const side = chosenSide();
const ranges: readonly Range[] = ["1m"];

/** A range, typed as a page's state is, not narrowed to the one it starts as. */
function chosenRange(): Range {
  return "1m";
}

const range = chosenRange();

function built(...elements: readonly ReactElement[]): boolean {
  return elements.every((element) => isValidElement(element));
}

/** Takes a side, as a page's state setter does. */
function setSide(next: Side): void {
  expectTypeOf(next).toEqualTypeOf<Side>();
}

/** Takes a number, as a page's state setter does. */
function setNumber(next: number): void {
  expectTypeOf(next).toBeNumber();
}

describe("RadioGroup", () => {
  test("hands onValueChange the type of its value, and its items take that type", () => {
    expect(
      built(
        <RadioGroup value={side} onValueChange={setSide} aria-label="Side" />,
        <RadioGroupItem<Side> value="sell" />,
      ),
    ).toBe(true);
  });

  test("refuses a handler or an item of another type", () => {
    expect(
      built(
        // @ts-expect-error -- the group's value is a side, so its handler is handed a side, not a number.
        <RadioGroup value={side} onValueChange={setNumber} aria-label="Side" />,
        // @ts-expect-error -- "hold" is not a side.
        <RadioGroup<Side> defaultValue="hold" aria-label="Side" />,
        // @ts-expect-error -- "hold" is not a side.
        <RadioGroupItem<Side> value="hold" />,
      ),
    ).toBe(true);
  });
});

describe("Tabs", () => {
  test("hands onValueChange its value's type, or null when it opens no tab", () => {
    expect(
      built(
        <Tabs
          value={side}
          onValueChange={(next) => {
            expectTypeOf(next).toEqualTypeOf<Side | null>();
          }}
        />,
        <TabsTrigger<Side> value="buy">Buy</TabsTrigger>,
        <TabsContent<Side> value="buy">Buying</TabsContent>,
      ),
    ).toBe(true);
  });

  test("refuses a handler that cannot take null, and a tab of another type", () => {
    expect(
      built(
        // @ts-expect-error -- Tabs hands `null` when no tab it could open is left, which a side's setter refuses.
        <Tabs value={side} onValueChange={setSide} />,
        // @ts-expect-error -- "hold" is not a side.
        <TabsTrigger<Side> value="hold">Hold</TabsTrigger>,
        // @ts-expect-error -- a tab's value is text, as Tabs' is.
        <TabsContent value={2}>Two</TabsContent>,
      ),
    ).toBe(true);
  });
});

describe("ToggleGroup", () => {
  test("takes one value, and hands onValueChange its type or null for none pressed", () => {
    expect(
      built(
        <ToggleGroup
          value={range}
          onValueChange={(next) => {
            expectTypeOf(next).toEqualTypeOf<Range | null>();
          }}
          aria-label="Range"
        />,
        // @ts-expect-error -- a list is for `multiple`.
        <ToggleGroup value={ranges} aria-label="Range" />,
      ),
    ).toBe(true);
  });

  test("with multiple, takes a list and hands onValueChange a list of its values' type", () => {
    expect(
      built(
        <ToggleGroup
          multiple
          value={ranges}
          onValueChange={(next) => {
            expectTypeOf(next).toEqualTypeOf<Range[]>();
          }}
          aria-label="Range"
        />,
        <ToggleGroupItem<Range> value="3m">3M</ToggleGroupItem>,
      ),
    ).toBe(true);
  });

  test("refuses a value or an item of another type", () => {
    expect(
      built(
        // @ts-expect-error -- "5y" is not a range.
        <ToggleGroup<Range> defaultValue="5y" aria-label="Range" />,
        // @ts-expect-error -- "5y" is not a range.
        <ToggleGroupItem<Range> value="5y">5Y</ToggleGroupItem>,
      ),
    ).toBe(true);
  });
});

describe("the menus' radio groups", () => {
  test("hand onValueChange the type of their value, and their items take that type", () => {
    expect(
      built(
        <DropdownMenuRadioGroup value={side} onValueChange={setSide} />,
        <DropdownMenuRadioItem<Side> value="sell">Sell</DropdownMenuRadioItem>,
        <ContextMenuRadioGroup value={side} onValueChange={setSide} />,
        <ContextMenuRadioItem<Side> value="sell">Sell</ContextMenuRadioItem>,
      ),
    ).toBe(true);
  });

  test("refuse a handler or an item of another type", () => {
    expect(
      built(
        // @ts-expect-error -- the group's value is a side, so its handler is handed a side.
        <DropdownMenuRadioGroup value={side} onValueChange={setNumber} />,
        // @ts-expect-error -- "hold" is not a side.
        <DropdownMenuRadioItem<Side> value="hold">Hold</DropdownMenuRadioItem>,
        // @ts-expect-error -- the group's value is a side, so its handler is handed a side.
        <ContextMenuRadioGroup value={side} onValueChange={setNumber} />,
        // @ts-expect-error -- "hold" is not a side.
        <ContextMenuRadioItem<Side> value="hold">Hold</ContextMenuRadioItem>,
      ),
    ).toBe(true);
  });
});
