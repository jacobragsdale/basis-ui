/* submitTo, a form's `onSubmitAsync` from its schema and its send: the value parsed once and sent, a 422's errors on
 * the fields of the schema's shape they name, and any other failure the form's own error, each cleared once the form
 * is submitted again. */

import { describe, expect, expectTypeOf, test, vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";
import { z } from "zod";

import { amountSchema } from "#components/amount-schema.ts";
import { errorsOnFields, submitTo } from "#api/form-errors.ts";
import type { SubmittedForm } from "#api/form-errors.ts";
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

/** A stand-in for TanStack Form's `FormApi`, as `onSubmitAsync` is given it: `change` sets its count of submits and
 * tells its subscribers, `listening` counts them. */
function submittedForm(attempts: number): SubmittedForm & {
  readonly setErrorMap: Mock<SubmittedForm["setErrorMap"]>;
  readonly change: (submissionAttempts: number) => void;
  readonly listening: () => number;
} {
  const state = { submissionAttempts: attempts };
  const listeners = new Set<(changed: typeof state) => void>();
  return {
    change: (submissionAttempts) => {
      state.submissionAttempts = submissionAttempts;
      for (const listener of listeners) {
        listener(state);
      }
    },
    listening: () => listeners.size,
    setErrorMap: vi.fn<SubmittedForm["setErrorMap"]>(),
    state,
    store: {
      subscribe: (listener) => {
        listeners.add(listener);
        return {
          unsubscribe: () => {
            listeners.delete(listener);
          },
        };
      },
    },
  };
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

  test("clears what a refusal placed once the form is submitted again, and only then", async () => {
    const form = submittedForm(1);
    const submit = submitTo(settlement, failing(unprocessable("#/face")));
    await submit({ formApi: form, value: filled });
    form.change(1);
    expect(form.setErrorMap).not.toHaveBeenCalled();
    form.change(2);
    expect(form.setErrorMap.mock.calls).toStrictEqual([[{ onSubmit: { fields: {} } }]]);
    form.change(3);
    expect(form.setErrorMap).toHaveBeenCalledTimes(1);
    expect(form.listening()).toBe(0);
  });

  test("leaves the form alone once it is sent", async () => {
    const form = submittedForm(1);
    await submitTo(settlement, async () => Promise.resolve())({ formApi: form, value: filled });
    form.change(2);
    expect(form.setErrorMap).not.toHaveBeenCalled();
    expect(form.listening()).toBe(0);
  });

  test("puts a 422's error on a field within one of the form's own, by TanStack Form's name for it", async () => {
    const leg = z.object({ price: z.number() });
    const order = z.object({ legs: z.array(leg) });
    const submit = submitTo(order, failing(unprocessable("#/legs/0/price")));
    await expect(submit({ value: { legs: [{ price: 99 }] } })).resolves.toStrictEqual({
      fields: { "legs[0].price": ["#/legs/0/price is wrong."] },
    });
  });

  test("sends nothing for a value the schema refuses at submit, placing its issues on their fields", async () => {
    const dated = settlement
      .extend({ settles: z.string() })
      .refine((value) => value.settles !== "2026-11-11", {
        message: "Settle on a business day.",
        path: ["settles"],
      });
    const send = vi.fn<() => Promise<unknown>>();
    const form = submittedForm(1);
    const submit = submitTo(dated, send);
    await expect(
      submit({ formApi: form, value: { ...filled, settles: "2026-11-11" } }),
    ).resolves.toStrictEqual({ fields: { settles: ["Settle on a business day."] } });
    expect(send).not.toHaveBeenCalled();
    form.change(2);
    expect(form.setErrorMap).toHaveBeenCalledOnce();
  });

  test("makes an issue of the whole value the form's own error, sending nothing", async () => {
    const whole = settlement.refine(() => false, { message: "Never." });
    const send = vi.fn<() => Promise<unknown>>();
    await expect(submitTo(whole, send)({ value: filled })).resolves.toBe("It was not sent.");
    expect(send).not.toHaveBeenCalled();
  });

  test("names the fields from the schema's shape, as errorsOnFields does", () => {
    expect(errorsOnFields(unprocessable("#/security_id"), settlement)).toStrictEqual({
      security_id: ["#/security_id is wrong."],
    });
  });
});
