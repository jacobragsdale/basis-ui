import "#styles.css";

import { Badge, CircleCheckIcon } from "@basis/ui";
import { describe, expect, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { FeedbackAndDisplay } from "./feedback-and-display.tsx";

const variants = [
  "default",
  "secondary",
  "outline",
  "ghost",
  "link",
  "success",
  "warning",
  "info",
  "destructive",
] as const;
const statuses = ["success", "warning", "info", "destructive"] as const;

/** A colour as the browser computes it, so it compares with a computed style. */
function computedColour(value: string): string {
  const probe = document.createElement("div");
  probe.style.color = value;
  document.body.append(probe);
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
}

describe("Badge", () => {
  test("is a span holding its text, marked as a badge with its variant", async () => {
    const screen = await render(<Badge variant="success">Settled</Badge>);
    const badge = screen.getByText("Settled");
    await expect.element(badge).toBeVisible();
    expect(badge.element().tagName).toBe("SPAN");
    await expect.element(badge).toHaveAttribute("data-slot", "badge");
    await expect.element(badge).toHaveAttribute("data-variant", "success");
  });

  test("render makes it a link, named by the link's text", async () => {
    const screen = await render(<Badge variant="outline" render={<a href="#trades">Trades</a>} />);
    await expect
      .element(screen.getByRole("link", { name: "Trades" }))
      .toHaveAttribute("href", "#trades");
  });

  test("an icon beside the word leaves the word as its text", async () => {
    const screen = await render(
      <Badge variant="success">
        <CircleCheckIcon data-icon="inline-start" />
        Settled
      </Badge>,
    );
    await expect.element(screen.getByText("Settled")).toHaveTextContent("Settled");
  });

  test("each variant looks different from every other", async () => {
    const screen = await render(
      <>
        {variants.map((variant) => (
          <Badge key={variant} variant={variant}>
            {variant}
          </Badge>
        ))}
      </>,
    );
    const looks = variants.map((variant) => {
      const style = getComputedStyle(screen.getByText(variant, { exact: true }).element());
      return [style.backgroundColor, style.color, style.borderColor].join(" ");
    });
    expect(new Set(looks).size).toBe(variants.length);
  });

  test("dot puts a circle in the text's colour before the label, hidden from assistive technology", async () => {
    const screen = await render(
      <Badge variant="success" dot>
        Settled
      </Badge>,
    );
    const badge = screen.getByText("Settled").element();
    const dot = badge.firstElementChild;
    const style = getComputedStyle(dot ?? badge);
    expect([
      dot instanceof HTMLElement ? dot.dataset["slot"] : undefined,
      dot?.getAttribute("aria-hidden"),
      style.backgroundColor,
      style.width === style.height,
      badge.textContent,
    ]).toStrictEqual(["badge-dot", "true", computedColour("var(--success)"), true, "Settled"]);
  });

  test("with dot, render makes it a link holding the dot and the badge's children", async () => {
    const screen = await render(
      <Badge dot render={<a href="#trades" aria-label="Trades" />}>
        Trades
      </Badge>,
    );
    const link = screen.getByRole("link", { name: "Trades" });
    await expect.element(link).toBeVisible();
    expect(link.element().querySelector('[data-slot="badge-dot"]')).not.toBeNull();
  });

  test.each(["compact", "comfortable"] as const)(
    "in the %s density it is its text's line and its border either side, so no descender clips",
    async (density) => {
      document.documentElement.dataset["density"] = density;
      try {
        const screen = await render(<Badge variant="secondary">Pending</Badge>);
        const style = getComputedStyle(screen.getByText("Pending").element());
        const line = Number(style.lineHeight.replace(/px$/u, ""));
        expect(style.height).toBe(`${String(line + 2)}px`);
      } finally {
        document.documentElement.dataset["density"] = "comfortable";
      }
    },
  );

  test.each(statuses)(
    "the %s variant is its status colour on its status's -subtle tint",
    async (status) => {
      const screen = await render(<Badge variant={status}>Status</Badge>);
      const style = getComputedStyle(screen.getByText("Status").element());
      expect(style.backgroundColor).toBe(computedColour(`var(--${status}-subtle)`));
      expect(style.color).toBe(computedColour(`var(--${status})`));
    },
  );
});

/** The values of `attribute` on the page's elements of a slot, such as each Alert's `data-variant`. */
function shown(container: HTMLElement, slot: string, attribute: string): Set<string | null> {
  const elements = container.querySelectorAll(`[data-slot="${slot}"]`);
  return new Set([...elements].map((element) => element.getAttribute(attribute)));
}

const sections = [
  "Alert",
  "Toast",
  "Badge",
  "Avatar",
  "Kbd",
  "Progress",
  "Spinner",
  "Skeleton",
  "Empty",
  "Table",
  "Typography",
] as const;

describe("the feedback and display page", () => {
  test("has a section for each component, named by its heading", async () => {
    const screen = await render(<FeedbackAndDisplay />);
    await Promise.all(
      sections.map(async (name) =>
        expect.element(screen.getByRole("region", { name, exact: true })).toBeVisible(),
      ),
    );
  });

  test("shows every Badge variant", async () => {
    const screen = await render(<FeedbackAndDisplay />);
    for (const variant of variants) {
      expect(shown(screen.container, "badge", "data-variant"), variant).toContain(variant);
    }
  });

  test("shows every variant and appearance of Alert, Empty and Skeleton, every Avatar size, every Table density, and numeric table cells", async () => {
    const screen = await render(<FeedbackAndDisplay />);
    const expected = [
      ["alert", "data-variant", ["default", ...statuses]],
      ["alert", "data-appearance", ["tinted", "quiet"]],
      ["table", "data-density", ["condensed", "default", "relaxed"]],
      ["empty", "data-variant", ["default", "outline"]],
      ["empty-icon", "data-variant", ["default", "icon"]],
      ["skeleton", "data-variant", ["default", "circle"]],
      ["avatar", "data-size", ["sm", "default", "lg"]],
      ["table-head", "data-variant", ["default", "numeric"]],
      ["table-cell", "data-variant", ["default", "numeric"]],
    ] as const;
    for (const [slot, attribute, values] of expected) {
      const found = shown(screen.container, slot, attribute);
      for (const value of values) {
        expect(found, `${slot} ${value}`).toContain(value);
      }
    }
  });

  test.each([
    ["Default", "Report queued"],
    ["Success", "Trade booked"],
    ["Warning", "Prices are stale"],
    ["Info", "Market closes early"],
    ["Destructive", "Order rejected"],
  ] as const)("its %s button raises the corresponding notification", async (label, title) => {
    const screen = await render(<FeedbackAndDisplay />);
    await screen.getByRole("button", { name: label, exact: true }).click();
    const notifications = page.getByRole("region", { name: "Notifications" });
    if (label === "Destructive") {
      await expect.element(page.getByRole("alert").filter({ hasText: title })).toBeVisible();
      const notice = notifications.getByText(title).element().closest('[data-slot="toast"]');
      expect(notice?.getAttribute("role")).toBe("alertdialog");
      expect(notice instanceof HTMLElement && notice.dataset["variant"]).toBe("destructive");
      return;
    }
    await expect
      .element(notifications.getByRole("dialog", { name: title }))
      .toHaveAttribute("data-variant", label.toLowerCase());
  });
});
