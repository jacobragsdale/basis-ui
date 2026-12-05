/* ErrorAlert offers one way forward at most: "Try again", or an action of the page's own, and its props type takes
 * one or the other, never both. The gallery's browser tests render it. */

import { expectTypeOf, test } from "vite-plus/test";

import type { ErrorAlertAction, ErrorAlertProps } from "#index.ts";

function loadLatest(): void {
  // A page would load the record again.
}

const reload: ErrorAlertAction = { label: "Load the latest version", onClick: loadLatest };

test("ErrorAlert takes onRetry or an action, or neither, never both", () => {
  expectTypeOf<{ error: unknown }>().toExtend<ErrorAlertProps>();
  expectTypeOf<{ error: unknown; onRetry: () => void }>().toExtend<ErrorAlertProps>();
  expectTypeOf<{ error: unknown; action: typeof reload }>().toExtend<ErrorAlertProps>();
  expectTypeOf<{ error: unknown; action: typeof reload | undefined }>().toExtend<ErrorAlertProps>();
  expectTypeOf<{
    error: unknown;
    onRetry: () => void;
    action: typeof reload;
  }>().not.toExtend<ErrorAlertProps>();
});
