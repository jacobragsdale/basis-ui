/* A status has the same name wherever it is shown, so that one value of an app's own can go to any of them. */

import type { ComponentProps } from "react";
import { expectTypeOf, test } from "vite-plus/test";

import type { Badge, StatCardProps, StatusDotProps } from "#index.ts";

type Status = "neutral" | "success" | "warning" | "info" | "destructive";

test("Badge, StatusDot and StatCard name a status alike", () => {
  expectTypeOf<NonNullable<StatusDotProps["variant"]>>().toEqualTypeOf<Status>();
  expectTypeOf<NonNullable<StatCardProps["tone"]>>().toEqualTypeOf<Status>();
  expectTypeOf<Status>().toExtend<ComponentProps<typeof Badge>["variant"]>();
});
