/* The steps `vp run shot` takes on a page before its picture, each given as `--step ACTION:ARGUMENT`:
 *
 *   click:TARGET        clicks it
 *   dblclick:TARGET     double-clicks it, as a grid's or a pivot's cell drills
 *   hover:TARGET        moves the pointer over it
 *   type:TARGET=TEXT    fills it with TEXT, replacing what it held; nothing after `=` clears it
 *   upload:FILE         chooses FILE, a path from the app's root, in the page's one file input
 *   upload:TARGET=FILE  chooses FILE in the file input TARGET names, or in the chooser TARGET opens when clicked
 *   press:KEY           presses a key, or a chord such as Control+k, on whatever has focus
 *   wait:MS             waits that many milliseconds
 *   wait:TARGET         waits until it shows
 *
 * A TARGET is a CSS selector when it starts with `#`, `.` or `[`, or after `css=`, as `css=main button`. Anything else
 * is a name: the accessible name of a control, its label or its placeholder, exactly, or failing those, an element's
 * exact text. Only what shows counts, and a target must be found once: none, or more than one, fails. In `type` and
 * `upload`, the first `=` outside brackets and quotes ends the TARGET, so `type:[name=amount]=100` types 100. A click,
 * double click or hover may end in `@X,Y`, a point in the element in CSS pixels from its top left corner, for what a
 * canvas draws, which has no element of its own: `dblclick:css=[role=grid]@180,52` double-clicks a pivot's cell.
 *
 * Every failure is one line that starts with ERROR and ends with the fix. */

import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { errors as playwrightErrors } from "playwright";
import type { Locator, Page } from "playwright";

import type { Step, Target } from "./shot-step-parse.ts";
import { TaskError } from "./task-error.ts";

/** How long a step waits for its target to show, and to take the action, and how often it looks. */
const stepSeconds = 5;
const millisecondsPerSecond = 1000;
const stepMs = stepSeconds * millisecondsPerSecond;
const pollMs = 100;

/** The roles of the controls a name picks, by their accessible name. */
const controlRoles = [
  "button",
  "checkbox",
  "combobox",
  "link",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
  "radio",
  "searchbox",
  "slider",
  "spinbutton",
  "switch",
  "tab",
  "textbox",
  "treeitem",
] as const;

/** What `target` picks on `page` that shows: for a name, the controls that have it, else the elements whose text it
 * is. */
async function candidates(page: Page, target: Target): Promise<Locator> {
  if ("css" in target) {
    return page.locator(target.css).filter({ visible: true });
  }
  const exact = { exact: true };
  let controls = page.getByLabel(target.name, exact).or(page.getByPlaceholder(target.name, exact));
  for (const role of controlRoles) {
    controls = controls.or(page.getByRole(role, { name: target.name, ...exact }));
  }
  const shown = controls.filter({ visible: true });
  return (await shown.count()) > 0
    ? shown
    : page.getByText(target.name, exact).filter({ visible: true });
}

/** How `target` reads in a failure: `"Save"` for a name, the selector for CSS. */
function described(target: Target): string {
  return "css" in target ? `matching ${target.css}` : `named ${JSON.stringify(target.name)}`;
}

/** The page the steps act on, its route, the stem of its files, from the app's root, as `.shots/home`, which a
 * failure points at, what waits for the page to settle after each step, and the app's root, which an upload's file
 * is found from. */
interface StepContext {
  readonly page: Page;
  readonly route: string;
  readonly files: string;
  readonly settle: () => Promise<void>;
  readonly root: string;
}

/** A step being taken: where, which, and its number, from 1. */
interface Taking {
  readonly context: StepContext;
  readonly step: Step;
  readonly number: number;
}

/** The start of a step's failure: `ERROR step 2, click:Save, `. */
function failing({ step, number }: Taking): string {
  return `ERROR step ${String(number)}, ${step.source}, `;
}

/** The one element `target` picks, once it shows, or the failure that says why none or several were found. */
async function found(taking: Taking, target: Target, waited = 0): Promise<Locator> {
  const { context, step } = taking;
  const picked = await candidates(context.page, target);
  const count = await picked.count();
  // Waiting for something to show is done once any one of several shows.
  if (count === 1 || (count > 1 && step.action === "wait")) {
    return picked.first();
  }
  if (count === 0 && waited < stepMs) {
    await sleep(pollMs);
    return found(taking, target, waited + pollMs);
  }
  throw new TaskError(
    count === 0
      ? `${failing(taking)}found nothing ${described(target)} on ${context.route} within ${String(stepSeconds)} s: pick a name from ${context.files}.aria.yml, written as the page stood, or give a CSS selector, as css=main button.`
      : `${failing(taking)}found ${String(count)} elements ${described(target)} on ${context.route}: give a name only one of them has, or a CSS selector that picks one, as css=main button.`,
  );
}

/** The failure of a step that timed out: for an upload, the chooser that never opened. */
function timeoutFailure(taking: Taking): string {
  const { context, step } = taking;
  return step.action === "upload"
    ? `${failing(taking)}found what it names on ${context.route}, but no file chooser opened within ${String(stepSeconds)} s: name the file input itself, by its label, as upload:CSV or Excel file=tests/trades.csv, or give its CSS selector, as upload:css=input[type=file]=tests/trades.csv.`
    : `${failing(taking)}could not ${step.action} on ${context.route} within ${String(stepSeconds)} s, as the element stayed hidden, disabled or covered: add the step that makes it ready before it, then look at ${context.files}.png, written as the page stood.`;
}

/** The failure a step's action threw, as one line with its fix. */
function actionFailure(taking: Taking, error: unknown): string {
  const { context, step } = taking;
  const at = failing(taking);
  const message = String(error instanceof Error ? error.message : error);
  if (step.action === "press" && message.includes("Unknown key")) {
    return `${at}names no key Playwright knows: give one such as Enter, Escape, Tab, ArrowDown or Control+k.`;
  }
  if (step.action === "type" && message.includes("not an <input>")) {
    return `${at}found an element that takes no text: name the field by its label or placeholder, or give its CSS selector, as type:#amount=100.`;
  }
  if (error instanceof playwrightErrors.TimeoutError) {
    return timeoutFailure(taking);
  }
  return `${at}failed on ${context.route} (${message.split("\n")[0] ?? ""}): look at ${context.files}.png and ${context.files}.aria.yml, written as the page stood, and fix the step.`;
}

/** The file inputs `target` names, shown or not, as a file input is often hidden under the button that opens it: by
 * its label, or by a CSS selector; every one on the page when there is no target. */
function fileInputs(page: Page, target?: Target): Locator {
  const inputs = page.locator("input[type=file]");
  if (target === undefined) {
    return inputs;
  }
  return "css" in target
    ? page.locator(target.css).and(inputs)
    : inputs.and(page.getByLabel(target.name, { exact: true }));
}

/** The page's one file input, once there is one, or the failure that says why there is none or several. */
async function onlyFileInput(taking: Taking, waited = 0): Promise<Locator> {
  const { context } = taking;
  const inputs = fileInputs(context.page);
  const count = await inputs.count();
  if (count === 1) {
    return inputs;
  }
  if (count === 0 && waited < stepMs) {
    await sleep(pollMs);
    return onlyFileInput(taking, waited + pollMs);
  }
  throw new TaskError(
    count === 0
      ? `${failing(taking)}found no file input on ${context.route} within ${String(stepSeconds)} s: add the step that shows the import before it, such as click:Import, then look at ${context.files}.png, written as the page stood.`
      : `${failing(taking)}found ${String(count)} file inputs on ${context.route}: name the one, by its label, as upload:CSV or Excel file=tests/trades.csv.`,
  );
}

/** Chooses the upload's file: in the file input its target names, or the page's one, set directly, else in the file
 * chooser its target opens when clicked. */
async function upload(
  taking: Taking,
  step: Extract<Step, { readonly action: "upload" }>,
): Promise<void> {
  const { context } = taking;
  const file = path.resolve(context.root, step.file);
  const options = { timeout: stepMs };
  const inputs =
    step.target === undefined ? await onlyFileInput(taking) : fileInputs(context.page, step.target);
  if (step.target === undefined || (await inputs.count()) === 1) {
    await inputs.setInputFiles(file, options);
    return;
  }
  const opener = await found(taking, step.target);
  const [chooser] = await Promise.all([
    context.page.waitForEvent("filechooser", options),
    opener.click(options),
  ]);
  await chooser.setFiles(file, options);
}

/** Takes a step that acts on the element its target picks, at its point when it gives one. */
async function act(
  taking: Taking,
  step: Extract<
    Step,
    { readonly target: Target; readonly action: "click" | "dblclick" | "hover" | "type" | "wait" }
  >,
): Promise<void> {
  const element = await found(taking, step.target);
  const options = { timeout: stepMs };
  const pointed =
    "at" in step && step.at !== undefined ? { ...options, position: step.at } : options;
  if (step.action === "click") {
    await element.click(pointed);
  } else if (step.action === "dblclick") {
    await element.dblclick(pointed);
  } else if (step.action === "hover") {
    await element.hover(pointed);
  } else if (step.action === "type") {
    await element.fill(step.text, options);
  }
}

/** Takes one step. */
async function take(taking: Taking): Promise<void> {
  const { context, step } = taking;
  if (step.action === "press") {
    await context.page.keyboard.press(step.key);
  } else if ("ms" in step) {
    await sleep(step.ms);
  } else if (step.action === "upload") {
    await upload(taking, step);
  } else {
    await act(taking, step);
  }
}

/** Takes the steps in turn, each once the page has settled after the one before, and fails with the first that
 * cannot be taken. */
async function takeSteps(context: StepContext, steps: readonly Step[], from = 0): Promise<void> {
  const step = steps[from];
  if (step === undefined) {
    return;
  }
  const taking = { context, number: from + 1, step };
  try {
    await take(taking);
  } catch (error) {
    throw error instanceof TaskError ? error : new TaskError(actionFailure(taking, error));
  }
  await context.settle();
  await takeSteps(context, steps, from + 1);
}

export { candidates, takeSteps };
export type { StepContext };
