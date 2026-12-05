import "#styles.css";

import { Field, FieldLabel, MonthPicker } from "@basis/ui";
import type { ComponentProps, ReactElement } from "react";
import { describe, expect, test, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { focusIsOn } from "./test-helpers.ts";

const month = (text: string): Temporal.PlainYearMonth => Temporal.PlainYearMonth.from(text);

/** A MonthPicker in a Field, labelled "Statement month". */
function StatementField(props: Partial<ComponentProps<typeof MonthPicker>>): ReactElement {
  return (
    <Field>
      <FieldLabel htmlFor="statement">Statement month</FieldLabel>
      <MonthPicker id="statement" {...props} />
    </Field>
  );
}

describe("MonthPicker", () => {
  test("with clearable, Clear empties it, hands null on and closes", async () => {
    const onValueChange = vi.fn<(next: Temporal.PlainYearMonth | null) => void>();
    const screen = await render(
      <StatementField defaultValue={month("2026-10")} clearable onValueChange={onValueChange} />,
    );
    const trigger = screen.getByRole("button", { name: "Statement month" });
    await userEvent.click(trigger);
    await userEvent.click(page.getByRole("button", { name: "Clear" }));
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
    await expect.element(trigger).toHaveTextContent("Pick a month");
    expect(onValueChange).toHaveBeenLastCalledWith(null);
    await userEvent.click(trigger);
    await expect.element(page.getByRole("button", { name: "Clear" })).toBeDisabled();
  });

  test("without clearable, offers no Clear; a value of null shows no month", async () => {
    const screen = await render(<StatementField value={null} />);
    const trigger = screen.getByRole("button", { name: "Statement month" });
    await expect.element(trigger).toHaveTextContent("Pick a month");
    await userEvent.click(trigger);
    await expect.element(page.getByRole("dialog")).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Clear" })).not.toBeInTheDocument();
  });

  test("names its month, and opens on it, focused and pressed", async () => {
    const screen = await render(<StatementField defaultValue={month("2026-10")} />);
    const trigger = screen.getByRole("button", { name: "Statement month" });
    await expect.element(trigger).toHaveTextContent("October 2026");
    await userEvent.click(trigger);
    const october = page.getByRole("button", { name: "Oct 2026" });
    await focusIsOn(october);
    await expect.element(october).toHaveAttribute("aria-pressed", "true");
  });

  test("the arrow keys move a month or a quarter, and Enter chooses", async () => {
    const onValueChange = vi.fn<(next: Temporal.PlainYearMonth) => void>();
    const screen = await render(
      <StatementField defaultValue={month("2026-10")} onValueChange={onValueChange} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Statement month" }));
    await focusIsOn(page.getByRole("button", { name: "Oct 2026" }));
    await userEvent.keyboard("{ArrowUp}");
    await focusIsOn(page.getByRole("button", { name: "Jul 2026" }));
    await userEvent.keyboard("{ArrowRight}{Enter}");
    expect(onValueChange.mock.lastCall?.[0]?.toString()).toBe("2026-08");
    await expect
      .element(screen.getByRole("button", { name: "Statement month" }))
      .toHaveTextContent("August 2026");
  });

  test("steps a year, and disables the months past its latest", async () => {
    const screen = await render(
      <StatementField defaultValue={month("2026-10")} max={month("2026-11")} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Statement month" }));
    await expect.element(page.getByRole("button", { name: "Dec 2026" })).toBeDisabled();
    await userEvent.click(page.getByRole("button", { name: "Previous year" }));
    await expect.element(page.getByRole("button", { name: "Dec 2025" })).toBeEnabled();
  });

  test("with no month and its latest before this one, opens on its latest, which Tab reaches", async () => {
    const latest = Temporal.Now.plainDateISO("America/New_York")
      .toPlainYearMonth()
      .subtract({ months: 1 });
    const name = `${latest.toPlainDate({ day: 1 }).toLocaleString("en-US", { month: "short" })} ${String(latest.year)}`;
    const screen = await render(<StatementField max={latest} />);
    await userEvent.click(screen.getByRole("button", { name: "Statement month" }));
    await focusIsOn(page.getByRole("button", { name }));
    await userEvent.keyboard("{ArrowRight}");
    await focusIsOn(page.getByRole("button", { name }));
    await userEvent.keyboard("{ArrowDown}");
    await focusIsOn(page.getByRole("button", { name }));
  });

  test("the arrow keys stop at its earliest month, and Tab comes back to the month focused", async () => {
    const screen = await render(
      <StatementField defaultValue={month("2026-03")} min={month("2026-02")} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Statement month" }));
    await focusIsOn(page.getByRole("button", { name: "Mar 2026" }));
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}{ArrowUp}");
    await focusIsOn(page.getByRole("button", { name: "Feb 2026" }));
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    await userEvent.keyboard("{Tab}");
    await focusIsOn(page.getByRole("button", { name: "Feb 2026" }));
  });

  test("a year with no month it takes cannot be stepped to", async () => {
    const screen = await render(
      <StatementField defaultValue={month("2026-03")} min={month("2026-02")} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Statement month" }));
    await expect
      .element(page.getByRole("button", { name: "Previous year" }))
      .toHaveAttribute("aria-disabled", "true");
  });

  test("a year's step pressed to the bound keeps the focus, and says it is disabled", async () => {
    const screen = await render(
      <StatementField defaultValue={month("2026-10")} max={month("2027-06")} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Statement month" }));
    const next = page.getByRole("button", { name: "Next year" });
    await focusIsOn(page.getByRole("button", { name: "Oct 2026" }));
    next.element().focus();
    // Pressed again at the bound, it does nothing, and the popover stays open round it.
    await userEvent.keyboard("{Enter}{Enter}");
    await expect.element(page.getByRole("button", { name: "Oct 2027" })).toBeVisible();
    await expect.element(next).toHaveAttribute("aria-disabled", "true");
    await expect.element(next).toHaveFocus();
  });
});
