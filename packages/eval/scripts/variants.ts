/* A task's variants, which `prove` checks beside its reference: each folder of `tasks/TASK/variants/` holds a
 * `variant.json` that says what it is and what the check must make of it, and `files/`, laid over the app once the
 * reference is. A variant that `passes` is another sound way of doing the task, which the check must pass, such as a
 * pivot where the reference has a table. A variant that `fails` is wrong work that a loosened assertion must still
 * reject: the check must fail, and only in the tests it names, each with a message that says what it names. */

import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

import type { CheckResult } from "./check.ts";
import { EvalError, readJson, tasksFolder } from "./common.ts";

const failingSchema = z.object({
  /** Part of the message the test fails with. */
  says: z.string().min(1),
  /** Part of the failing test's full name. */
  test: z.string().min(1),
});

const variantSchema = z.union([
  z.object({ about: z.string().min(1), passes: z.literal(true) }),
  z.object({ about: z.string().min(1), fails: z.array(failingSchema).min(1) }),
]);

type VariantSpec = z.output<typeof variantSchema>;

interface Variant {
  readonly name: string;
  /** The folder laid over the app. */
  readonly files: string;
  readonly spec: VariantSpec;
}

/** The variants of `task`, in the order of their names; none for a task without a variants/ folder. */
function variantsOf(task: string): readonly Variant[] {
  const folder = path.join(tasksFolder, task, "variants");
  if (!existsSync(folder)) {
    return [];
  }
  return readdirSync(folder)
    .toSorted()
    .map((name) => {
      const file = path.join(folder, name, "variant.json");
      const read = existsSync(file) ? variantSchema.safeParse(readJson(file)) : undefined;
      if (read?.success !== true) {
        throw new EvalError(
          `ERROR ${file} does not say what the check makes of the variant: write {"about": "...", "passes": true} or {"about": "...", "fails": [{"test": "...", "says": "..."}]}.`,
        );
      }
      return { files: path.join(folder, name, "files"), name, spec: read.data };
    });
}

/** Whether the check's `result` on a variant is what its spec says, and if not, why: undefined when it holds. */
function variantMiss(spec: VariantSpec, result: CheckResult): string | undefined {
  if ("passes" in spec) {
    return result.ok ? undefined : "the check failed a variant it must pass";
  }
  if (result.ok) {
    return "the check passed a variant it must fail";
  }
  const expected = (failure: CheckResult["failed"][number]): boolean =>
    spec.fails.some(
      (each) => failure.name.includes(each.test) && failure.message.includes(each.says),
    );
  const others = result.failed.filter((failure) => !expected(failure));
  if (others.length > 0) {
    return `the check failed it elsewhere too: ${others.map((failure) => failure.name).join("; ")}`;
  }
  const unmet = spec.fails.filter(
    (each) =>
      !result.failed.some(
        (failure) => failure.name.includes(each.test) && failure.message.includes(each.says),
      ),
  );
  return unmet.length === 0
    ? undefined
    : `no test failed as it names: ${unmet.map((each) => `${each.test}, saying ${each.says}`).join("; ")}`;
}

export { variantMiss, variantsOf };
export type { Variant, VariantSpec };
