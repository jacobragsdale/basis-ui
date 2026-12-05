import "#styles.css";

import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Input,
  Sheet,
  SheetContent,
  SheetTitle,
  ShortcutProvider,
  Textarea,
  useShortcut,
} from "@basis/ui";
import type { ReactElement, ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

/** Declares `r`, which calls `onRefresh`. */
function Refresh({
  onRefresh,
  description = "Refresh the positions",
}: {
  readonly onRefresh: () => void;
  readonly description?: string;
}): null {
  useShortcut("r", description, onRefresh);
  return null;
}

/** Declares `mod+s`, which calls `onSave`. */
function Save({
  onSave,
  description = "Save the view",
}: {
  readonly onSave: () => void;
  readonly description?: string;
}): null {
  useShortcut("mod+s", description, onSave);
  return null;
}

function Shortcuts({ children }: { readonly children: ReactNode }): ReactElement {
  return <ShortcutProvider>{children}</ShortcutProvider>;
}

/** A ticket in an open dialog, which declares `r` and `mod+s` of its own, with a field and a button. */
function TicketDialog({
  onRefresh,
  onSave,
}: {
  readonly onRefresh: () => void;
  readonly onSave: () => void;
}): ReactElement {
  return (
    <Dialog defaultOpen>
      <DialogContent>
        <DialogTitle>Book a trade</DialogTitle>
        <Refresh onRefresh={onRefresh} description="Refresh the ticket's price" />
        <Save onSave={onSave} description="Book the trade" />
        <Input aria-label="Quantity" />
        <Button>Price</Button>
      </DialogContent>
    </Dialog>
  );
}

/** What was typed into a field: an input's or a textarea's value, or an editable element's text. */
function typedInto(field: Element): string {
  return field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
    ? field.value
    : (field.textContent ?? "");
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a shortcut inside a dialog", () => {
  test("runs there, with or without a modifier, while the page's for the same keys wait", async () => {
    const error = vi.spyOn(console, "error");
    const onPageRefresh = vi.fn<() => void>();
    const onPageSave = vi.fn<() => void>();
    const onTicketRefresh = vi.fn<() => void>();
    const onTicketSave = vi.fn<() => void>();
    await render(
      <Shortcuts>
        <Refresh onRefresh={onPageRefresh} />
        <Save onSave={onPageSave} />
        <TicketDialog onRefresh={onTicketRefresh} onSave={onTicketSave} />
      </Shortcuts>,
    );
    await userEvent.click(page.getByRole("button", { name: "Price" }));
    await userEvent.keyboard("r{Control>}s{/Control}");
    expect(
      [onTicketRefresh, onTicketSave, onPageRefresh, onPageSave, error].map(
        (spy) => spy.mock.calls.length,
      ),
    ).toStrictEqual([1, 1, 0, 0, 0]);
  });

  test("waits for a plain key typed into the dialog's field, and runs with a modifier there", async () => {
    const onRefresh = vi.fn<() => void>();
    const onSave = vi.fn<() => void>();
    await render(
      <Shortcuts>
        <TicketDialog onRefresh={onRefresh} onSave={onSave} />
      </Shortcuts>,
    );
    await userEvent.click(page.getByRole("textbox", { name: "Quantity" }));
    await userEvent.keyboard("r{Control>}s{/Control}");
    expect([onRefresh.mock.calls.length, onSave.mock.calls.length]).toStrictEqual([0, 1]);
  });

  test("of two dialogs open, runs in the one in front, while the one behind waits", async () => {
    const onBehind = vi.fn<() => void>();
    const onFront = vi.fn<() => void>();
    await render(
      <Shortcuts>
        <Dialog defaultOpen>
          <DialogContent>
            <DialogTitle>Book a trade</DialogTitle>
            <Save onSave={onBehind} description="Book the trade" />
            <Dialog defaultOpen>
              <DialogContent>
                <DialogTitle>Confirm</DialogTitle>
                <Save onSave={onFront} description="Confirm the trade" />
              </DialogContent>
            </Dialog>
          </DialogContent>
        </Dialog>
      </Shortcuts>,
    );
    await expect.element(page.getByRole("dialog", { name: "Confirm" })).toBeVisible();
    await userEvent.keyboard("{Control>}s{/Control}");
    expect([onFront.mock.calls.length, onBehind.mock.calls.length]).toStrictEqual([1, 0]);
  });
});

describe("a shortcut inside a sheet", () => {
  test("runs there, and the page's answers again once the sheet has closed", async () => {
    const onPage = vi.fn<() => void>();
    const onSheet = vi.fn<() => void>();
    await render(
      <Shortcuts>
        <Save onSave={onPage} />
        <Sheet defaultOpen>
          <SheetContent>
            <SheetTitle>Trade</SheetTitle>
            <Save onSave={onSheet} description="Save the trade" />
          </SheetContent>
        </Sheet>
      </Shortcuts>,
    );
    const sheet = page.getByRole("dialog", { name: "Trade" });
    await expect.element(sheet).toBeVisible();
    await userEvent.keyboard("{Control>}s{/Control}{Escape}");
    await expect.element(sheet).not.toBeInTheDocument();
    await userEvent.keyboard("{Control>}s{/Control}");
    expect([onSheet.mock.calls.length, onPage.mock.calls.length]).toStrictEqual([1, 1]);
  });
});

describe("a plain key typed into a field", () => {
  test.each([
    ["an Input", <Input key="input" aria-label="Note" />],
    ["a Textarea", <Textarea key="textarea" aria-label="Note" />],
    // An editable element with no role, so only its being editable keeps the key from the shortcut.
    ["a contenteditable element", <div key="editable" aria-label="Note" contentEditable />],
  ])("is the field's in %s, and a modifier's shortcut still runs there", async (_name, field) => {
    const onRefresh = vi.fn<() => void>();
    const onSave = vi.fn<() => void>();
    await render(
      <Shortcuts>
        <Refresh onRefresh={onRefresh} />
        <Save onSave={onSave} />
        {field}
      </Shortcuts>,
    );
    const note = page.getByLabelText("Note");
    await userEvent.click(note);
    await userEvent.keyboard("rr{Control>}s{/Control}");
    expect([
      onRefresh.mock.calls.length,
      onSave.mock.calls.length,
      typedInto(note.element()),
    ]).toStrictEqual([0, 1, "rr"]);
  });
});
