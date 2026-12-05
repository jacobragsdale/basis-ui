import "#styles.css";

import { Field, FieldLabel, TimeInput } from "@basis/ui";
import type { ComponentProps, ReactElement } from "react";
import { describe, expect, test, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import type { Locator } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { inCompactDensity } from "./test-helpers.ts";
import { TimeInputSection } from "./time-input.tsx";

const time = (text: string): Temporal.PlainTime => Temporal.PlainTime.from(text);

/** A TimeInput in a Field, labelled "Cut-off". */
function CutOffField(props: ComponentProps<typeof TimeInput>): ReactElement {
  return (
    <Field>
      <FieldLabel htmlFor="cut-off">Cut-off</FieldLabel>
      <TimeInput id="cut-off" {...props} />
    </Field>
  );
}

/** The last time a mock was handed, as text, or `null`. */
function lastTime(onValueChange: {
  readonly mock: { readonly lastCall?: readonly unknown[] | undefined };
}): string | null {
  const [last] = onValueChange.mock.lastCall ?? [];
  return last instanceof Temporal.PlainTime ? last.toString({ smallestUnit: "minute" }) : null;
}

/** Presses `keys` in the field and waits for it to show `shown`. */
async function pressTo(input: Locator, keys: string, shown: string): Promise<void> {
  await userEvent.keyboard(keys);
  await expect.element(input).toHaveValue(shown);
}

describe("TimeInput", () => {
  test.each([
    { shown: "09:30", typed: "9:30" },
    { shown: "09:30", typed: "930" },
    { shown: "09:30", typed: "0930" },
    { shown: "09:30", typed: "9.30" },
    { shown: "21:30", typed: "9:30 pm" },
    { shown: "14:05", typed: "14:05" },
  ])("$typed is taken as $shown once the field is left", async ({ shown, typed }) => {
    const onValueChange = vi.fn<(next: Temporal.PlainTime | null) => void>();
    const screen = await render(<CutOffField onValueChange={onValueChange} />);
    const input = screen.getByRole("textbox", { name: "Cut-off" });
    await userEvent.click(input);
    await userEvent.keyboard(typed);
    await expect.element(input).toHaveValue(typed);
    expect(onValueChange).not.toHaveBeenCalled();
    await userEvent.tab();
    await expect.element(input).toHaveValue(shown);
    expect(lastTime(onValueChange)).toBe(shown);
  });

  test("Enter takes what was typed, and Up and Down step by its minutes to whole steps", async () => {
    const onValueChange = vi.fn<(next: Temporal.PlainTime | null) => void>();
    const screen = await render(<CutOffField step={15} onValueChange={onValueChange} />);
    const input = screen.getByRole("textbox", { name: "Cut-off" });
    await userEvent.click(input);
    await pressTo(input, "932{Enter}", "09:32");
    await pressTo(input, "{ArrowUp}", "09:45");
    await pressTo(input, "{ArrowUp}{ArrowUp}", "10:15");
    await pressTo(input, "{ArrowDown}", "10:00");
    expect(lastTime(onValueChange)).toBe("10:00");
  });

  test("steps from what is typed, and stops at its earliest and latest", async () => {
    const screen = await render(<CutOffField min={time("08:00")} max={time("17:00")} step={30} />);
    const input = screen.getByRole("textbox", { name: "Cut-off" });
    await userEvent.click(input);
    await pressTo(input, "{ArrowUp}", "08:00");
    await pressTo(input, "{ArrowDown}", "08:00");
    await userEvent.fill(input, "16:50");
    await pressTo(input, "{ArrowUp}{ArrowUp}", "17:00");
  });

  test("text that is no time leaves it empty, marked invalid with the reason", async () => {
    const onValueChange = vi.fn<(next: Temporal.PlainTime | null) => void>();
    const screen = await render(
      <CutOffField defaultValue={time("15:00")} onValueChange={onValueChange} />,
    );
    const input = screen.getByRole("textbox", { name: "Cut-off" });
    await userEvent.fill(input, "25:00");
    await expect.element(input).not.toHaveAttribute("aria-invalid");
    await userEvent.tab();
    await expect.element(input).toHaveValue("25:00");
    await expect.element(input).toHaveAttribute("aria-invalid", "true");
    await expect
      .element(input)
      .toHaveAccessibleDescription('"25:00" is not a time of day: a day runs from 00:00 to 23:59.');
    expect(onValueChange).toHaveBeenLastCalledWith(null);
  });

  test("a time outside its bounds is refused with the bound it passes", async () => {
    const screen = await render(<CutOffField max={time("17:00")} />);
    const input = screen.getByRole("textbox", { name: "Cut-off" });
    await userEvent.fill(input, "5:30 pm");
    await userEvent.keyboard("{Enter}");
    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent("17:30 is after 17:00, the latest time this field takes.");
  });

  test("with seconds, takes and shows them; without, refuses them", async () => {
    const screen = await render(
      <>
        <Field>
          <FieldLabel htmlFor="stamped">Stamped</FieldLabel>
          <TimeInput id="stamped" seconds />
        </Field>
        <CutOffField />
      </>,
    );
    const stamped = screen.getByRole("textbox", { name: "Stamped" });
    await userEvent.fill(stamped, "093015");
    await userEvent.tab();
    await expect.element(stamped).toHaveValue("09:30:15");
    const cutOff = screen.getByRole("textbox", { name: "Cut-off" });
    await userEvent.fill(cutOff, "9:30:15");
    await userEvent.tab();
    await expect.element(cutOff).toHaveAttribute("aria-invalid", "true");
  });

  test("a value set from outside replaces a refused time and its reason", async () => {
    const screen = await render(<CutOffField value={null} />);
    const input = screen.getByRole("textbox", { name: "Cut-off" });
    await userEvent.fill(input, "noon");
    await userEvent.tab();
    await expect.element(page.getByRole("alert")).toBeVisible();
    await screen.rerender(<CutOffField value={time("12:00")} />);
    await expect.element(input).toHaveValue("12:00");
    await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  });

  test("stays at least 24 px tall in the compact density, in the mono face", async () => {
    await inCompactDensity(async () => {
      const screen = await render(<CutOffField size="sm" />);
      const input = screen.getByRole("textbox", { name: "Cut-off" }).element();
      expect(input.getBoundingClientRect().height).toBeGreaterThanOrEqual(24);
      expect(getComputedStyle(input).fontFamily).toContain("JetBrains Mono");
    });
  });

  test("the section shows each time in 24 hours", async () => {
    const screen = await render(<TimeInputSection />);
    await expect.element(screen.getByRole("textbox", { name: "Cut-off" })).toHaveValue("15:00");
    await expect
      .element(screen.getByRole("textbox", { name: "Stamped at" }))
      .toHaveValue("09:30:15");
  });
});
