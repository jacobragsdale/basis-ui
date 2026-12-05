/* What every hidden check shares, copied beside it into the app's src/__eval__/: the API a check answers, which falls
 * back to the app's own fixtures for any GET the check does not test, opening a page from the sidebar, choosing an
 * option in whatever control a page gives a choice (a select, a combobox, a radio group or a group of toggles), and
 * finding a value shown on the page as its own text. Each finds by role, label and visible text, never by class, so a
 * page passes however it is built, as long as a user can do the same. */

import { fixtureHandlers, generatedHandlers } from "@basis/ui/fixtures";
import type { LoadedFixture } from "@basis/ui/fixtures";
import { mockApi, screen, userEvent, waitFor, within } from "@basis/ui/testing";
import type { MockApi } from "@basis/ui/testing";
import { getResponse, http } from "msw";
import type { RequestHandler } from "msw";

/** How long a page may take to show what a check waits for: a lazy route, a query and, on the grid, the engine. */
const patience = { timeout: 10_000 };

/** Where the setup file `basisTest()` adds keeps the loader of the fixture-mode plugin's test module. */
const fixturesKey = Symbol.for("@basis/ui/testing:fixtures");

const silent = {
  error: (): void => undefined,
  event: (): void => undefined,
  timing: (): void => undefined,
};

/** The app's own fixtures, then orval's generated handlers, as `vp dev`'s fixture mode and the app's `checkRoutes`
 * answer a request; none when the test run lacks the plugin's module. */
async function appFixtures(): Promise<readonly RequestHandler[]> {
  const loader: unknown = Reflect.get(globalThis, fixturesKey);
  if (typeof loader !== "function") {
    return [];
  }
  const module = (await Reflect.apply(loader, undefined, [])) as {
    readonly fixtures?: readonly LoadedFixture[];
    readonly generated?: () => Promise<Readonly<Record<string, unknown>>>;
  };
  const generated = generatedHandlers((await module.generated?.()) ?? {});
  return fixtureHandlers({
    fixtures: module.fixtures ?? [],
    generated,
    records: [],
    telemetry: silent,
  });
}

/** The API a check answers: `handlers`, the check's own, first; then, for a GET none of them answers, the app's
 * fixtures and generated handlers, as the app's own tests answer it, so a page that reads more than the check tests,
 * such as the desks or a bond search, still loads. Any other request no handler answers fails the test, as
 * `mockApi`'s does. */
async function checkApi(...handlers: RequestHandler[]): Promise<MockApi> {
  const fallback = await appFixtures();
  const gets = http.get("*/api/*", async ({ request }) => getResponse([...fallback], request));
  return mockApi(...handlers, gets);
}

/** Clicks the link named `name` in the app's sidebar, or anywhere when the page has no sidebar link by that name. */
async function openFromSidebar(name: RegExp): Promise<void> {
  const user = userEvent.setup();
  const sidebar = await screen.findByRole("complementary", {}, patience);
  const inSidebar = within(sidebar).queryAllByRole("link", { name });
  const link = inSidebar[0] ?? (await screen.findAllByRole("link", { name }, patience))[0];
  if (link === undefined) {
    throw new Error(`No link named ${String(name)} in the sidebar.`);
  }
  await user.click(link);
}

const choiceRoles = ["combobox", "radiogroup", "listbox", "group", "tablist"] as const;

/** The control that holds a choice named `label`: a select, a combobox, a group of radios or toggles. */
async function findChoice(label: RegExp): Promise<HTMLElement> {
  return waitFor(() => {
    for (const role of choiceRoles) {
      const found = screen.queryAllByRole(role, { name: label });
      if (found[0] !== undefined) {
        return found[0];
      }
    }
    const labelled = screen
      .queryAllByLabelText(label)
      .find(
        (element) =>
          element instanceof HTMLSelectElement || element.getAttribute("aria-haspopup") !== null,
      );
    if (labelled !== undefined) {
      return labelled;
    }
    throw new Error(`No select, combobox or group of options is named ${String(label)}.`);
  }, patience);
}

/** The option named `option` that the open popup shows. */
async function findOption(option: string): Promise<HTMLElement> {
  const name = new RegExp(`^\\s*${option}\\s*$`, "iu");
  return waitFor(() => {
    for (const role of ["option", "menuitemradio", "menuitemcheckbox", "menuitem"] as const) {
      const found = screen.queryAllByRole(role, { name });
      if (found[0] !== undefined) {
        return found[0];
      }
    }
    throw new Error(`No option named ${option} is shown.`);
  }, patience);
}

/** Chooses `option` in the control named `label`, as a user would. */
async function choose(label: RegExp, option: string): Promise<void> {
  const user = userEvent.setup();
  const control = await findChoice(label);
  if (control instanceof HTMLSelectElement) {
    await user.selectOptions(control, within(control).getByRole("option", { name: option }));
    return;
  }
  const role = control.getAttribute("role");
  if (role === "radiogroup" || role === "group" || role === "tablist" || role === "listbox") {
    const name = new RegExp(`^\\s*${option}\\s*$`, "iu");
    const choice = (["radio", "button", "tab", "option", "checkbox"] as const)
      .flatMap((inner) => within(control).queryAllByRole(inner, { name }))
      .at(0);
    if (choice !== undefined) {
      await user.click(choice);
      return;
    }
  }
  await user.click(control);
  if (control instanceof HTMLInputElement) {
    await user.type(control, option);
  }
  await user.click(await findOption(option));
  if (screen.queryAllByRole("listbox").length > 0 && control instanceof HTMLInputElement) {
    await user.keyboard("{Escape}");
  }
}

function escaped(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}

/** Whether some element's own text holds `text` as a value of its own, not as part of a longer number: `4.125%` is in
 * "4.125%" and "Coupon 4.125%", but not in "4.1250%" or "$42,000,000,000.00". */
function shownAsItself(text: string): boolean {
  const value = new RegExp(`(^|[\\s:(])${escaped(text)}($|[\\s,;)])`, "u");
  return [...document.body.querySelectorAll("*")].some((element) => {
    const own = (element.textContent ?? "").replaceAll(/\s+/gu, " ").trim();
    return value.test(own);
  });
}

/** Waits until `text` is shown as a value of its own. */
async function expectShown(text: string): Promise<void> {
  await waitFor(() => {
    if (!shownAsItself(text)) {
      throw new Error(`The page does not show ${text} as a value of its own.`);
    }
  }, patience);
}

/** The text of every column header the page shows. */
function columnHeaders(): readonly string[] {
  return screen.queryAllByRole("columnheader").map((header) => header.textContent ?? "");
}

/** The table rows that hold `text`, in a table or a grid of the page's own, header rows left out. */
function rowsWith(text: string): readonly HTMLElement[] {
  return screen
    .queryAllByRole("row")
    .filter(
      (row) =>
        within(row).queryAllByRole("columnheader").length === 0 &&
        (row.textContent ?? "").includes(text),
    );
}

/** The open dialog, an alert dialog or a plain one, but not a toast, which is a dialog that is not modal. */
function openDialog(): HTMLElement | null {
  const dialogs = [...screen.queryAllByRole("alertdialog"), ...screen.queryAllByRole("dialog")];
  return dialogs.find((dialog) => dialog.getAttribute("aria-modal") !== "false") ?? null;
}

/** Words on a dialog's button that close it without acting. */
const dismissive = /^\s*(?:cancel|close|no|back|keep\b.*|don'?t\b.*|not now|dismiss)\s*$/iu;

/** Confirms the dialog: the button whose name says it acts (`confirm`), never one that only dismisses it. */
async function confirmDialog(dialog: HTMLElement, confirm: RegExp): Promise<void> {
  const user = userEvent.setup();
  const buttons = within(dialog)
    .getAllByRole("button")
    .filter((button) => !dismissive.test(button.textContent ?? ""));
  const chosen = buttons.find((button) => confirm.test(button.textContent ?? ""));
  if (chosen === undefined) {
    throw new Error(`The dialog has no button that confirms, as ${String(confirm)}.`);
  }
  await user.click(chosen);
}

/** Presses `button`, then confirms with the button named `confirm` the dialog the press opened, should the page ask: a
 * modal dialog that does not hold `button`. A dialog that holds the form, as an edit opened in a dialog does, is not
 * a confirmation, and its submit button is not pressed twice. */
async function pressAndConfirm(button: HTMLElement, confirm: RegExp): Promise<void> {
  const user = userEvent.setup();
  const before = openDialog();
  await user.click(button);
  const dialog = openDialog();
  if (dialog !== null && dialog !== before && !dialog.contains(button)) {
    await confirmDialog(dialog, confirm);
  }
}

/** The smallest element whose text holds `text`. */
function smallestHolding(text: string): HTMLElement | undefined {
  const holding = [...document.body.querySelectorAll<HTMLElement>("*")].filter((element) =>
    (element.textContent ?? "").replaceAll(/\s+/gu, " ").includes(text),
  );
  return holding.find(
    (element) => ![...element.children].some((child) => holding.includes(child as HTMLElement)),
  );
}

/** Whether a message holding `text` names one of `names` near it: the closest element around the message that holds
 * a name holds no table, grid or list of rows, so the name is the message's, not a row's elsewhere on the page. A
 * table row that holds both counts, as a row of refusals does. */
function messageNames(text: string, names: readonly string[]): boolean {
  let around: HTMLElement | null = smallestHolding(text) ?? null;
  while (around !== null && around !== document.body) {
    const said = around.textContent ?? "";
    if (names.some((name) => said.includes(name))) {
      return around.querySelector("table, [role=grid], [role=table], [role=row]") === null;
    }
    around = around.parentElement;
  }
  return false;
}

/** The one text input labelled `label`, not a checkbox or a button. */
function input(label: RegExp): HTMLInputElement {
  const found = screen
    .getAllByLabelText(label)
    .filter(
      (element): element is HTMLInputElement =>
        element instanceof HTMLInputElement &&
        !["checkbox", "radio", "file"].includes(element.type),
    );
  const [first] = found;
  if (first === undefined) {
    throw new Error(`No text input is labelled ${String(label)}.`);
  }
  return first;
}

/** Whether `error` sits beside `field` alone: the nearest element holding both holds no other text input. */
function besideItsField(field: HTMLElement, error: string): boolean {
  let around: HTMLElement | null = field.parentElement;
  while (around !== null && !(around.textContent ?? "").includes(error)) {
    around = around.parentElement;
  }
  if (around === null) {
    return false;
  }
  return (
    around.querySelectorAll("input:not([type=hidden]), textarea, [role=combobox]").length === 1
  );
}

export {
  besideItsField,
  checkApi,
  choose,
  columnHeaders,
  confirmDialog,
  expectShown,
  input,
  messageNames,
  openDialog,
  openFromSidebar,
  patience,
  pressAndConfirm,
  rowsWith,
  shownAsItself,
};
