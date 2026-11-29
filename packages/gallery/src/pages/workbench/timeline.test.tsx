import "#styles.css";

import { Timeline } from "@basis/ui";
import { describe, expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { trades } from "./fixtures.ts";
import { eventsOf } from "./samples.tsx";

const [settled] = trades;

describe("Timeline", () => {
  test("is an ordered list of its events, in the order given, each with its time and actor", async () => {
    if (settled === undefined) {
      throw new Error("No trades.");
    }
    const screen = await render(<Timeline aria-label="Trade history" events={eventsOf(settled)} />);
    const list = screen.getByRole("list", { name: "Trade history" });
    expect(list.element().tagName).toBe("OL");
    const items = list.getByRole("listitem").all();
    expect(items.map((item) => item.element().querySelector("p")?.textContent)).toStrictEqual([
      "Booked",
      "Allocated",
      "Confirmed by the counterparty",
      "Settled at Fedwire",
    ]);
    await expect.element(items[0]?.getByText("A. Trader") ?? list).toBeVisible();
    await expect.element(items[0]?.getByText("2026-11-04 09:30:00") ?? list).toBeVisible();
    await expect.element(items[1]?.getByText("Three accounts, pro rata.") ?? list).toBeVisible();
  });

  test("names each event's status by its dot, and an event without one gets an unnamed dot", async () => {
    const screen = await render(
      <Timeline
        events={[
          {
            event: "Booked",
            key: "a",
            status: { label: "Booked", variant: "info" },
            time: "09:30",
          },
          { event: "Commented", key: "b", time: "09:45" },
        ]}
      />,
    );
    const dots = screen.getByRole("img").all();
    expect(dots.map((dot) => dot.element().getAttribute("aria-label"))).toStrictEqual(["Booked"]);
    expect(screen.container.querySelectorAll("[data-slot=timeline-event]")).toHaveLength(2);
  });

  test("its dots sit one above the other on the line that joins them", async () => {
    if (settled === undefined) {
      throw new Error("No trades.");
    }
    const screen = await render(<Timeline aria-label="Trade history" events={eventsOf(settled)} />);
    const lefts = screen
      .getByRole("img")
      .all()
      .map((dot) => Math.round(dot.element().getBoundingClientRect().left));
    expect(new Set(lefts).size).toBe(1);
  });
});
