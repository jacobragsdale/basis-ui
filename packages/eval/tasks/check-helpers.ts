/* What every hidden check shares, copied beside it into the app's src/__eval__/: opening a page from the sidebar,
 * choosing an option in whatever control a page gives a choice (a select, a combobox, a radio group or a group of
 * toggles), and finding a value shown on the page as its own text. Each finds by role, label and visible text, never
 * by class, so a page passes however it is built, as long as a user can do the same. */

import { screen, userEvent, waitFor, within } from "@basis/ui/testing";

/** How long a page may take to show what a check waits for: a lazy route, a query and, on the grid, the engine. */
const patience = { timeout: 10_000 };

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

export { choose, columnHeaders, expectShown, openFromSidebar, patience, shownAsItself };
