/* submitTo, a form's `onSubmitAsync` from its schema and its send: the value parsed once and sent, a 422's errors on
 * the fields of the schema's shape they name, and any other failure the form's own error. */

import { describe, expect, expectTypeOf, test, vi } from "vite-plus/test";
import { z } from "zod";

import { amountSchema } from "#components/amount-schema.ts";
import { errorsOnFields, submitTo } from "#api/form-errors.ts";
import { ApiError } from "#api/fetch.ts";

const settlement = z.object({ face: amountSchema(), security_id: z.string().length(12) });
const filled: z.input<typeof settlement> = { face: "1mm", security_id: "US91282CRF04" };

/** The ApiError a 422 throws, naming each field by its pointer. */
function unprocessable(...pointers: readonly string[]): ApiError {
  const errors = pointers.map((pointer) => ({ detail: `${pointer} is wrong.`, pointer }));
  return new ApiError(422, { errors, status: 422, type: "about:blank" }, "Unprocessable");
}

/** A send that fails with `error`. */
function failing(error: Error): () => Promise<unknown> {
  return vi.fn<() => Promise<unknown>>().mockRejectedValue(error);
}

describe(submitTo, () => {
  test("sends the value as the schema parses it, and leaves nothing once sent", async () => {
    const sent: unknown[] = [];
    const submit = submitTo(settlement, async (data) => {
      expectTypeOf(data).toEqualTypeOf<{ face: number; security_id: string }>();
      sent.push(data);
      return Promise.resolve();
    });
    await expect(submit({ value: filled })).resolves.toBeUndefined();
    expect(sent).toStrictEqual([{ face: 1_000_000, security_id: "US91282CRF04" }]);
  });

  test("puts a 422's errors on the fields of the schema they name", async () => {
    const submit = submitTo(settlement, failing(unprocessable("#/face")));
    await expect(submit({ value: filled })).resolves.toStrictEqual({
      fields: { face: ["#/face is wrong."] },
    });
  });

  test("makes a 422 that names a field the form lacks the form's own error", async () => {
    const error = unprocessable("#/face", "#/book");
    const submit = submitTo(settlement, failing(error), { message: "Not recorded." });
    await expect(submit({ value: filled })).resolves.toBe("Not recorded.");
    expect(errorsOnFields(error, settlement)).toBeUndefined();
  });

  test("makes any other failure the form's own error", async () => {
    const submit = submitTo(settlement, failing(new ApiError(502, { type: "about:blank" }, "Bad")));
    await expect(submit({ value: filled })).resolves.toBe("It was not sent.");
  });

  test("names the fields from the schema's shape, as errorsOnFields does", () => {
    expect(errorsOnFields(unprocessable("#/security_id"), settlement)).toStrictEqual({
      security_id: ["#/security_id is wrong."],
    });
  });
});
