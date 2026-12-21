// @vitest-environment happy-dom
/* The form fields' values: a rate AmountInput reads the value it was given, a DatePicker keeps its own value, and a
 * disabled Combobox changes nothing; and only a submit Button submits the form. */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import {
  AmountInput,
  Button,
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  DatePicker,
  rateSuffixes,
} from "#index.ts";

afterEach(cleanup);

function RateField({ initial }: { readonly initial: number }): ReactElement {
  const [value, setValue] = useState<number | string | null>(initial);
  return (
    <AmountInput
      aria-label="Coupon"
      value={value}
      onValueChange={setValue}
      suffixes={rateSuffixes}
    />
  );
}

describe(AmountInput, () => {
  test.each([
    [0.0525, "5.25%"],
    [0.05, "5%"],
    [0.000_001, "0.0001%"],
    [-0.5, "-50%"],
    [0, "0%"],
  ])("shows the rate %d as %s, which it reads back", async (rate, text) => {
    render(<RateField initial={rate} />);
    const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Coupon" });
    expect(input.value).toBe(text);
    await userEvent.click(input);
    await userEvent.tab();
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe(`= ${text}`);
  });

  test("refuses the native min, max and step, which a text input ignores", () => {
    // @ts-expect-error -- amountSchema checks a value's bounds.
    expect(<AmountInput min={0} />).toBeDefined();
    // @ts-expect-error -- amountSchema checks a value's bounds.
    expect(<AmountInput max={1} />).toBeDefined();
    // @ts-expect-error -- amountSchema checks a value's tick.
    expect(<AmountInput step={1} />).toBeDefined();
  });
});

describe(DatePicker, () => {
  test("starts with its defaultValue, and keeps the date picked", () => {
    const change = vi.fn<(value: string | null) => void>();
    render(<DatePicker aria-label="Settle" defaultValue="2026-12-21" onValueChange={change} />);
    const input = screen.getByLabelText<HTMLInputElement>("Settle");
    expect(input.value).toBe("2026-12-21");
    fireEvent.change(input, { target: { value: "2026-12-22" } });
    expect(input.value).toBe("2026-12-22");
    fireEvent.change(input, { target: { value: "" } });
    expect(change.mock.calls).toStrictEqual([["2026-12-22"], [null]]);
  });

  test("shows a value that arrives after it", () => {
    const { rerender } = render(<DatePicker aria-label="Settle" value={undefined} />);
    rerender(<DatePicker aria-label="Settle" value="2026-12-21" />);
    expect(screen.getByLabelText<HTMLInputElement>("Settle").value).toBe("2026-12-21");
  });
});

describe(Combobox, () => {
  test("can be neither edited, cleared nor opened while disabled", () => {
    render(
      <Combobox items={["Rates", "Credit"]} disabled defaultValue="Rates">
        <ComboboxInput aria-label="Book" showClear />
        <ComboboxContent>
          <ComboboxList>
            {(book: string) => (
              <ComboboxItem key={book} value={book}>
                {book}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>,
    );
    const input = screen.getByRole<HTMLInputElement>("combobox", { name: "Book" });
    expect(input.disabled).toBe(true);
    for (const name of ["Show options", "Clear"]) {
      expect(screen.getByRole<HTMLButtonElement>("button", { hidden: true, name }).disabled).toBe(
        true,
      );
    }
  });
});

describe(Button, () => {
  test('submits its form only with type="submit"', () => {
    const submitted = vi.fn<() => void>();
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submitted();
        }}
      >
        <Button>Preview</Button>
        <Button type="submit">Book</Button>
      </form>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(submitted).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Book" }));
    expect(submitted).toHaveBeenCalledOnce();
  });
});
