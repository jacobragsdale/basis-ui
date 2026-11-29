import "#styles.css";

import {
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@basis/ui";
import type { ReactElement } from "react";
import { describe, expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { CardSection } from "./card.tsx";

function FullCard({ size }: { readonly size: "default" | "sm" }): ReactElement {
  return (
    <Card size={size}>
      <CardHeader>
        <CardTitle>Desk exposure</CardTitle>
        <CardDescription>As of the close</CardDescription>
        <CardAction>
          <Button variant="outline" size="sm">
            Refresh
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>Within limits</CardContent>
      <CardFooter>Updated at the close</CardFooter>
    </Card>
  );
}

/** A colour as the browser computes it, such as `var(--muted)`, so it compares with a computed style. */
function colourOf(value: string): string {
  const probe = document.createElement("div");
  probe.style.color = value;
  document.body.append(probe);
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
}

/** The card that holds `element`. */
function cardOf(element: Element): HTMLElement {
  const card = element.closest<HTMLElement>('[data-slot="card"]');
  if (card === null) {
    throw new Error("The element is not inside a card.");
  }
  return card;
}

describe("Card", () => {
  test("shows each part's content, and its action is a button named by its text", async () => {
    const screen = await render(<FullCard size="default" />);
    await expect.element(screen.getByText("Desk exposure")).toBeVisible();
    await expect.element(screen.getByText("As of the close")).toBeVisible();
    await expect.element(screen.getByText("Within limits")).toBeVisible();
    await expect.element(screen.getByText("Updated at the close")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Refresh" })).toBeVisible();
  });

  test("the action sits at the header's end, level with the title", async () => {
    const screen = await render(<FullCard size="default" />);
    const title = screen.getByText("Desk exposure").element().getBoundingClientRect();
    const action = screen
      .getByRole("button", { name: "Refresh" })
      .element()
      .getBoundingClientRect();
    expect(action.left).toBeGreaterThanOrEqual(title.right);
    expect(action.top).toBe(title.top);
  });

  test.each([
    ["default", "20px"],
    ["sm", "12px"],
  ] as const)("at size %s, its content is inset %s", async (size, inset) => {
    const screen = await render(<FullCard size={size} />);
    const content = screen.getByText("Within limits").element();
    expect(getComputedStyle(content).paddingLeft).toBe(inset);
    expect(getComputedStyle(cardOf(content)).paddingTop).toBe(inset);
  });

  test("the footer's top line is the theme's border colour, not the text colour", async () => {
    const screen = await render(<FullCard size="default" />);
    const footer = getComputedStyle(screen.getByText("Updated at the close").element());
    expect(footer.borderTopWidth).toBe("1px");
    expect(footer.borderTopColor).not.toBe(footer.color);
  });

  test("its title is the body's size at semibold weight", async () => {
    const screen = await render(<FullCard size="default" />);
    const title = getComputedStyle(screen.getByText("Desk exposure").element());
    const body = getComputedStyle(screen.getByText("Within limits").element());
    expect([title.fontSize, title.fontWeight]).toStrictEqual([body.fontSize, "600"]);
  });

  test("default is edged and raised, flat edged only, and inset a muted well with neither", async () => {
    const variants = ["default", "flat", "inset"] as const;
    const screen = await render(
      <>
        {variants.map((variant) => (
          <Card key={variant} variant={variant}>
            <CardContent>{variant}</CardContent>
          </Card>
        ))}
      </>,
    );
    const [raised, flat, inset] = variants.map((variant) =>
      getComputedStyle(cardOf(screen.getByText(variant, { exact: true }).element())),
    );
    // The edge is a ring, a box shadow in the border's colour; the raised card adds the theme's raised shadow to it.
    const border = colourOf("var(--border)");
    expect([raised, flat, inset].map((style) => style?.boxShadow.includes(border))).toStrictEqual([
      true,
      true,
      false,
    ]);
    expect(raised?.boxShadow).not.toBe(flat?.boxShadow);
    expect([raised, flat, inset].map((style) => style?.backgroundColor)).toStrictEqual([
      colourOf("var(--card)"),
      colourOf("var(--card)"),
      colourOf("var(--muted)"),
    ]);
  });

  test("a band header sits flush with the card's top, on the muted fill, ruled off below", async () => {
    const screen = await render(
      <Card>
        <CardHeader variant="band">
          <CardTitle>Curve</CardTitle>
        </CardHeader>
        <CardContent>Within limits</CardContent>
      </Card>,
    );
    const header = screen.getByText("Curve").element().parentElement;
    const card = cardOf(screen.getByText("Within limits").element());
    expect(header?.getBoundingClientRect().top).toBe(card.getBoundingClientRect().top);
    const style = getComputedStyle(header ?? card);
    expect(style.backgroundColor).toBe(colourOf("var(--muted)"));
    expect(style.borderBottomWidth).toBe("1px");
  });
});

describe("the Card section", () => {
  test("shows a card at each size", async () => {
    const screen = await render(<CardSection />);
    const sizes = screen
      .getByText("Desk exposure")
      .all()
      .map((title) => cardOf(title.element()).dataset["size"]);
    expect(sizes).toStrictEqual(["default", "sm"]);
  });

  test("shows each variant, and a band header", async () => {
    const screen = await render(<CardSection />);
    const variants = new Set(
      [...screen.container.querySelectorAll<HTMLElement>('[data-slot="card"]')].map(
        (card) => card.dataset["variant"],
      ),
    );
    expect(
      [...variants].toSorted((one, other) => (one ?? "").localeCompare(other ?? "")),
    ).toStrictEqual(["default", "flat", "inset"]);
    expect(
      screen.container.querySelector('[data-slot="card-header"][data-variant="band"]'),
    ).not.toBeNull();
  });
});
