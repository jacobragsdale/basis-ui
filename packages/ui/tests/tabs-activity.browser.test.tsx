/* TabsContent with `keepMounted`: uses React's `Activity` so a hidden tab preserves local state while cleaning up
 * effects until it becomes visible again. */

import { cleanup, render, screen } from "@testing-library/react";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { afterEach, expect, test } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import "#styles/styles.css";
import { Button, Tabs, TabsContent, TabsList, TabsTrigger } from "#index.ts";

afterEach(cleanup);

function CounterPanel({
  onEffectChange,
}: {
  readonly onEffectChange: (active: boolean) => void;
}): ReactElement {
  const [count, setCount] = useState(0);
  useEffect(() => {
    onEffectChange(true);
    return () => {
      onEffectChange(false);
    };
  }, [onEffectChange]);
  return (
    <Button
      onClick={() => {
        setCount((current) => current + 1);
      }}
    >
      Count: {count}
    </Button>
  );
}

test("keepMounted preserves tab state while pausing effects via Activity", async () => {
  const events: boolean[] = [];
  render(
    <Tabs defaultValue="positions">
      <TabsList>
        <TabsTrigger value="positions">Positions</TabsTrigger>
        <TabsTrigger value="trades">Trades</TabsTrigger>
      </TabsList>
      <TabsContent value="positions" keepMounted>
        <CounterPanel
          onEffectChange={(active) => {
            events.push(active);
          }}
        />
      </TabsContent>
      <TabsContent value="trades">Trades panel</TabsContent>
    </Tabs>,
  );

  await userEvent.click(screen.getByRole("button", { name: "Count: 0" }));
  expect(screen.getByRole("button", { name: "Count: 1" })).toBeDefined();
  expect(events.at(-1)).toBe(true);

  await userEvent.click(screen.getByRole("tab", { name: "Trades" }));
  expect(screen.getByText("Trades panel")).toBeDefined();
  expect(events.at(-1)).toBe(false);

  await userEvent.click(screen.getByRole("tab", { name: "Positions" }));
  expect(screen.getByRole("button", { name: "Count: 1" })).toBeDefined();
  expect(events.at(-1)).toBe(true);
});
