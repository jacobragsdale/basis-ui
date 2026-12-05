/* The settlement instruction: each of step 9.7's form fields bound on TanStack Form, writing what its control holds,
 * showing the schema's errors once touched, and showing a 422's error that `submitTo` puts on it. */

import "#styles.css";

import { ApiError } from "@basis/ui";
import type { ValidationProblem } from "@basis/ui";
import { describe, expect, test, vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { InstructionForm } from "./instruction-form.tsx";
import type { Instruction, SentInstruction } from "./instruction-schema.ts";

const filled: Instruction = {
  autoConfirm: false,
  books: ["rates"],
  comment: "Roll the position.",
  counterparty: "cp-north",
  cutOff: "14:00",
  month: "2026-10",
  period: { end: "2026-11-11", start: "2026-11-02" },
  price: 99.5,
  side: "Buy",
};

/** Each field's control, by its role and name, and the field its 422 names. */
const controls = [
  { field: "side", name: "Side", role: "radiogroup" },
  { field: "counterparty", name: "Counterparty", role: "combobox" },
  { field: "books", name: "Books", role: "combobox" },
  { field: "price", name: "Price", role: "textbox" },
  { field: "cutOff", name: "Cut-off", role: "textbox" },
  { field: "period", name: "Accrual period", role: "button" },
  { field: "month", name: "Statement month", role: "button" },
  { field: "autoConfirm", name: "Auto-confirm", role: "switch" },
  { field: "comment", name: "Comment", role: "textbox" },
] as const;

/** A send that the API answers with a 422 naming every field, each with its own detail. */
async function refuseEveryField(): Promise<never> {
  await Promise.resolve();
  const problem: ValidationProblem = {
    errors: controls.map(({ field }) => ({ detail: `Refused: ${field}.`, pointer: `#/${field}` })),
    status: 422,
    title: "Unprocessable Content",
    type: "about:blank",
  };
  throw new ApiError(422, problem, "Refused.");
}

/** The API's 422 naming `field`, with the detail `Refused: FIELD.`. */
async function refuseOne(field: string): Promise<never> {
  await Promise.resolve();
  const problem: ValidationProblem = {
    errors: [{ detail: `Refused: ${field}.`, pointer: `#/${field}` }],
    status: 422,
    title: "Unprocessable Content",
    type: "about:blank",
  };
  throw new ApiError(422, problem, "Refused.");
}

/** A send the API answers with a 422 naming each of `refused` in turn, one a send, and takes after them. */
function refusing(
  ...refused: readonly string[]
): Mock<(instruction: SentInstruction) => Promise<unknown>> {
  const send = vi.fn<(instruction: SentInstruction) => Promise<unknown>>(async () =>
    Promise.resolve(),
  );
  for (const field of refused) {
    send.mockImplementationOnce(async () => refuseOne(field));
  }
  return send;
}

/** Changes the side, price, cut-off, auto-confirm, comment and books, through each control as a user would. */
async function changeEveryField(): Promise<void> {
  await userEvent.click(page.getByRole("radio", { name: "Sell" }));
  await userEvent.fill(page.getByRole("textbox", { name: "Price" }), "99-16+");
  await userEvent.fill(page.getByRole("textbox", { name: "Cut-off" }), "2:30 pm");
  await userEvent.click(page.getByRole("switch", { name: "Auto-confirm" }));
  await userEvent.fill(
    page.getByRole("textbox", { name: "Comment" }),
    "Settle at the desk's cut-off.",
  );
  await userEvent.click(page.getByRole("combobox", { name: "Books" }));
  await userEvent.click(page.getByRole("option", { name: "Credit" }));
  await userEvent.keyboard("{Escape}");
}

describe("every form field on TanStack Form", () => {
  test("a 422 naming every field puts its detail on each, marked invalid", async () => {
    await render(<InstructionForm start={filled} send={refuseEveryField} />);
    await userEvent.click(page.getByRole("button", { name: "Send instruction" }));
    await Promise.all(
      controls.map(async ({ field, name, role }) => {
        const control = page.getByRole(role, { exact: true, name });
        await expect.element(control).toHaveAttribute("aria-invalid", "true");
        await expect
          .element(control)
          .toHaveAccessibleDescription(new RegExp(`Refused: ${field}\\.`, "u"));
      }),
    );
  });

  test("the stand-in API's 422 lands on the price it refuses", async () => {
    await render(<InstructionForm start={{ ...filled, price: 101.5 }} />);
    await userEvent.click(page.getByRole("button", { name: "Send instruction" }));
    const price = page.getByRole("textbox", { name: "Price" });
    await expect.element(price).toHaveAttribute("aria-invalid", "true");
    await expect
      .element(price)
      .toHaveAccessibleDescription(/Above the desk's limit of 101 for this bond\./u);
    await expect
      .element(page.getByRole("textbox", { name: "Cut-off" }))
      .toHaveAttribute("aria-invalid", "false");
  });

  test("each field writes what its control holds, and the form sends the schema's output", async () => {
    const send = vi.fn<(instruction: SentInstruction) => Promise<unknown>>(async () =>
      Promise.resolve(),
    );
    await render(
      <InstructionForm start={{ ...filled, comment: undefined, period: null }} send={send} />,
    );
    await changeEveryField();
    await userEvent.click(page.getByRole("button", { name: "Send instruction" }));
    await expect.element(page.getByText("Sent to the desk.")).toBeVisible();
    expect(send.mock.lastCall?.[0]).toStrictEqual({
      autoConfirm: true,
      books: ["rates", "credit"],
      comment: "Settle at the desk's cut-off.",
      counterparty: "cp-north",
      cutOff: "14:30",
      month: "2026-10",
      period: null,
      price: 99.515625,
      side: "Sell",
    });
  });

  test("searches for a counterparty only from the characters its minLength asks for", async () => {
    await render(<InstructionForm />);
    const counterparty = page.getByRole("combobox", { name: "Counterparty" });
    await userEvent.type(counterparty, "S");
    await expect.element(page.getByText("Type at least 2 characters to search.")).toBeVisible();
    await expect
      .element(page.getByRole("option", { name: "Sample Capital Markets" }))
      .not.toBeInTheDocument();
    await userEvent.type(counterparty, "a");
    await expect
      .element(page.getByRole("option", { name: "Sample Capital Markets" }))
      .toBeVisible();
  });

  test("opens on the counterparty and the price it holds, the price in 32nds", async () => {
    await render(<InstructionForm start={filled} />);
    await expect
      .element(page.getByRole("combobox", { name: "Counterparty" }))
      .toHaveValue("Northwind Securities");
    await expect.element(page.getByRole("textbox", { name: "Price" })).toHaveValue("99-16");
    await expect
      .element(page.getByRole("button", { name: "Statement month" }))
      .toHaveTextContent("October 2026");
  });

  test("a month cleared shows the schema's error, and a price that is none its reason", async () => {
    await render(<InstructionForm start={filled} />);
    await userEvent.click(page.getByRole("button", { name: "Statement month" }));
    await userEvent.click(page.getByRole("dialog").getByRole("button", { name: "Clear" }));
    await expect
      .element(page.getByRole("button", { name: "Statement month" }))
      .toHaveAccessibleDescription(/Choose a statement month\./u);
    await userEvent.fill(page.getByRole("textbox", { name: "Price" }), "99-32");
    await userEvent.tab();
    await expect
      .element(page.getByRole("textbox", { name: "Price" }))
      .toHaveAccessibleDescription(/has more than 31 32nds/u);
  });
});

describe("a form the API refused, sent again", () => {
  const price = page.getByRole("textbox", { name: "Price" });
  const cutOff = page.getByRole("textbox", { name: "Cut-off" });
  const send = page.getByRole("button", { name: "Send instruction" });

  test("is sent once another field than the one named changes, and its answer clears the error", async () => {
    const refused = refusing("price");
    await render(<InstructionForm start={filled} send={refused} />);
    await userEvent.click(send);
    await expect.element(price).toHaveAttribute("aria-invalid", "true");
    await userEvent.fill(page.getByRole("textbox", { name: "Comment" }), "Price agreed by phone.");
    await userEvent.click(send);
    await expect.element(page.getByText("Sent to the desk.")).toBeVisible();
    expect(refused).toHaveBeenCalledTimes(2);
    await expect.element(price).toHaveAttribute("aria-invalid", "false");
    await expect.element(price).not.toHaveAccessibleDescription(/Refused/u);
  });

  test("is sent as it is, and the new answer's errors take the place of the old", async () => {
    const refused = refusing("price", "cutOff");
    await render(<InstructionForm start={filled} send={refused} />);
    await userEvent.click(send);
    await expect.element(price).toHaveAccessibleDescription(/Refused: price\./u);
    await userEvent.click(send);
    await expect.element(cutOff).toHaveAccessibleDescription(/Refused: cutOff\./u);
    expect(refused).toHaveBeenCalledTimes(2);
    await expect.element(price).toHaveAttribute("aria-invalid", "false");
    await expect.element(price).not.toHaveAccessibleDescription(/Refused/u);
  });

  test("loses the error of the field the user changes, and keeps the others'", async () => {
    await render(<InstructionForm start={filled} send={refusing("price")} />);
    await userEvent.click(send);
    await expect.element(price).toHaveAttribute("aria-invalid", "true");
    await userEvent.fill(cutOff, "13:00");
    await expect.element(price).toHaveAccessibleDescription(/Refused: price\./u);
    await userEvent.fill(price, "99-08");
    await expect.element(price).toHaveAttribute("aria-invalid", "false");
    await expect.element(price).not.toHaveAccessibleDescription(/Refused/u);
  });

  test("is not sent while the schema refuses a field", async () => {
    const refused = refusing("price");
    await render(<InstructionForm start={filled} send={refused} />);
    await userEvent.click(send);
    await expect.element(price).toHaveAttribute("aria-invalid", "true");
    await userEvent.click(page.getByRole("button", { name: "Statement month" }));
    await userEvent.click(page.getByRole("dialog").getByRole("button", { name: "Clear" }));
    await userEvent.click(send);
    await expect
      .element(page.getByRole("button", { name: "Statement month" }))
      .toHaveAccessibleDescription(/Choose a statement month\./u);
    expect(refused).toHaveBeenCalledTimes(1);
  });
});
