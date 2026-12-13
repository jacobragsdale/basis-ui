import "#styles.css";
/* Button's raised looks and its solid destructive variant. */

import { Button, Input } from "@basis/ui";
import { describe, expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { inCompactDensity } from "#pages/feedback-and-display/test-support.ts";

/** The computed box shadow and colour of an element with `className` and the text colour `color`, such as the
 * theme's `shadow-control` or `var(--card)`. */
function probed(
  className: string,
  color: string,
): { readonly boxShadow: string; readonly color: string } {
  const probe = document.createElement("div");
  probe.className = className;
  probe.style.color = color;
  document.body.append(probe);
  const { boxShadow, color: computed } = getComputedStyle(probe);
  probe.remove();
  return { boxShadow, color: computed };
}

describe("Button's looks", () => {
  test("default and outline are raised by the theme's button shadow, outline on the card's surface, and ghost is flat", async () => {
    const raised = ["default", "outline", "destructive-solid", "ghost"] as const;
    // Out of the pointer's reach, so no hover's colour is read mid-transition.
    const screen = await render(
      <div className="pointer-events-none">
        {raised.map((variant) => (
          <Button key={variant} variant={variant}>
            {variant}
          </Button>
        ))}
      </div>,
    );
    const styles = raised.map((variant) =>
      getComputedStyle(screen.getByRole("button", { exact: true, name: variant }).element()),
    );
    const shadow = probed("shadow-control", "").boxShadow;
    expect(styles.map((style) => style.boxShadow === shadow)).toStrictEqual([
      true,
      true,
      true,
      false,
    ]);
    expect(styles[1]?.backgroundColor).toBe(probed("", "var(--card)").color);
  });

  test.each(["light", "dark"])(
    "Ink, the one theme, in %s mode raises buttons and recesses fields",
    async (mode) =>
      inCompactDensity(async () => {
        const screen = await render(
          <div className={mode}>
            <Button>Apply</Button>
            <Button variant="ghost">Cancel</Button>
            <Input aria-label="Issuer" />
          </div>,
        );
        const apply = getComputedStyle(screen.getByRole("button", { name: "Apply" }).element());
        const cancel = getComputedStyle(screen.getByRole("button", { name: "Cancel" }).element());
        const field = getComputedStyle(screen.getByRole("textbox").element());
        expect(apply.height).toBe("32px");
        expect(apply.boxShadow).toContain("inset");
        expect(field.boxShadow).toContain("inset");
        expect(field.boxShadow).not.toBe(apply.boxShadow);
        expect(cancel.boxShadow).toBe("none");
      }),
  );

  test("destructive-solid is the destructive colour, with its foreground on it", async () => {
    const screen = await render(
      <div className="pointer-events-none">
        <Button variant="destructive-solid">Delete</Button>
      </div>,
    );
    const style = getComputedStyle(screen.getByRole("button", { name: "Delete" }).element());
    expect([style.backgroundColor, style.color]).toStrictEqual([
      probed("", "var(--destructive)").color,
      probed("", "var(--destructive-foreground)").color,
    ]);
  });
});
