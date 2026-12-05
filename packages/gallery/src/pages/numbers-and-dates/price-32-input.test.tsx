import "#styles.css";

import { Field, FieldLabel, Price32Input } from "@basis/ui";
import type { ComponentProps, ReactElement } from "react";
import { describe, expect, test, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { Price32InputSection } from "./price-32-input.tsx";
import { inCompactDensity } from "./test-helpers.ts";

/** A Price32Input in a Field, labelled "Price". */
function PriceField(props: ComponentProps<typeof Price32Input>): ReactElement {
  return (
    <Field>
      <FieldLabel htmlFor="price">Price</FieldLabel>
      <Price32Input id="price" {...props} />
    </Field>
  );
}

describe("Price32Input", () => {
  test.each([
    { echo: "= 99.5", shown: "99-16", typed: "99-16", value: 99.5 },
    { echo: "= 99.515625", shown: "99-16+", typed: "99-16+", value: 99.515625 },
    { echo: "= 99.5078125", shown: "99-162", typed: "99-162", value: 99.5078125 },
    { echo: "= 99.515625", shown: "99-16+", typed: "99-164", value: 99.515625 },
    { echo: "= 99.5", shown: "99-16", typed: "99.5", value: 99.5 },
    { echo: "= 99", shown: "99-00", typed: "99", value: 99 },
  ])(
    "$typed reads as $value, echoes $echo, and shows as $shown once left",
    async ({ echo, shown, typed, value }) => {
      const onValueChange = vi.fn<(next: number | string | null) => void>();
      const screen = await render(<PriceField onValueChange={onValueChange} />);
      const input = screen.getByRole("textbox", { name: "Price" });
      await userEvent.click(input);
      await userEvent.keyboard(typed);
      await expect.element(input).toHaveValue(typed);
      await expect.element(screen.getByRole("status")).toHaveTextContent(echo);
      expect(onValueChange).toHaveBeenLastCalledWith(value);
      await userEvent.tab();
      await expect.element(input).toHaveValue(shown);
    },
  );

  test("text it cannot read is held as text, marked invalid once left, with the reason", async () => {
    const onValueChange = vi.fn<(next: number | string | null) => void>();
    const screen = await render(<PriceField onValueChange={onValueChange} />);
    const input = screen.getByRole("textbox", { name: "Price" });
    await userEvent.fill(input, "99-32");
    await expect.element(screen.getByRole("alert")).not.toBeInTheDocument();
    await userEvent.tab();
    await expect.element(input).toHaveValue("99-32");
    await expect.element(input).toHaveAttribute("aria-invalid", "true");
    await expect
      .element(input)
      .toHaveAccessibleDescription(
        '"99-32" has more than 31 32nds: a point has 32, so write 00 to 31.',
      );
    expect(onValueChange).toHaveBeenLastCalledWith("99-32");
  });

  test("refuses a decimal between two eighths of a 32nd, naming the nearest, never rounding it", async () => {
    const onValueChange = vi.fn<(next: number | string | null) => void>();
    const screen = await render(<PriceField onValueChange={onValueChange} />);
    const input = screen.getByRole("textbox", { name: "Price" });
    await userEvent.fill(input, "99.51");
    await userEvent.tab();
    await expect.element(input).toHaveValue("99.51");
    await expect
      .element(screen.getByRole("alert"))
      .toHaveTextContent(
        '"99.51" falls between two eighths of a 32nd: the nearest price is 99-163, or write it in 32nds.',
      );
    expect(onValueChange).toHaveBeenLastCalledWith("99.51");
  });

  test("a value set from outside shows in 32nds, and one off the 32nds as its decimal", async () => {
    const screen = await render(<PriceField value={101.984375} />);
    const input = screen.getByRole("textbox", { name: "Price" });
    await expect.element(input).toHaveValue("101-31+");
    await screen.rerender(<PriceField value={99.51} />);
    await expect.element(input).toHaveValue("99.51");
  });

  test("clearing the field gives null and no echo", async () => {
    const onValueChange = vi.fn<(next: number | string | null) => void>();
    const screen = await render(<PriceField defaultValue={99.5} onValueChange={onValueChange} />);
    await userEvent.clear(screen.getByRole("textbox", { name: "Price" }));
    expect(onValueChange).toHaveBeenLastCalledWith(null);
    await expect.element(screen.getByRole("status")).not.toBeInTheDocument();
  });

  test("shows the form's errors while what is typed reads", async () => {
    const screen = await render(
      <PriceField defaultValue={99.5} errors={[{ message: "Above the desk's limit." }]} />,
    );
    await expect.element(screen.getByRole("alert")).toHaveTextContent("Above the desk's limit.");
  });

  test("stays at least 24 px tall in the compact density, in the mono face", async () => {
    await inCompactDensity(async () => {
      const screen = await render(<PriceField size="sm" />);
      const input = screen.getByRole("textbox", { name: "Price" }).element();
      expect(input.getBoundingClientRect().height).toBeGreaterThanOrEqual(24);
      expect(getComputedStyle(input).fontFamily).toContain("JetBrains Mono");
    });
  });

  test("the section names each field and shows the offer in 32nds", async () => {
    const screen = await render(<Price32InputSection />);
    await expect.element(screen.getByRole("textbox", { name: "Bid" })).toHaveValue("");
    await expect.element(screen.getByRole("textbox", { name: "Offer" })).toHaveValue("99-162");
  });
});
