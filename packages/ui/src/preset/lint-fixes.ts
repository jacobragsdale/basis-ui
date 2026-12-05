/* The fix `vp run verify` gives for the stock lint rules agents meet most, in place of the rule's own help, which ends
 * "Consider …" or names a web page an agent cannot open (docs/design/toolchain.md, The toolchain, at its strictest).
 * The rules are the ones round 2's 72 trials failed on most, counted from their verify output. Each fix is said in
 * this framework's terms: the helper, component or form an app writes instead. verify-tools.ts reads it by the rule's
 * code, as Oxlint reports it, such as `eslint(max-statements)`. */

/** Each rule's fix, by its code. */
const ownFixes: Readonly<Record<string, string>> = {
  "eslint(id-length)":
    "name it for what it holds, as row, trade or index; only _, a, b, c, e, h, i, k, l, v, x and y may be one letter, and an API's property keeps the name the API gives it.",
  "eslint(max-lines)":
    "move a part the file holds into a file of its own beside it, as a dialog, a form or a table's columns, and import it.",
  "eslint(max-statements)":
    "move steps into named functions beside it, as building a request's body in one and showing the outcome in another; a test (*.test.ts) has no such limit.",
  "eslint(no-await-in-loop)":
    "run them through eachLimited from @basis/ui/utils, as await eachLimited(rows, 1, book), which sends one at a time and gives each row's result or error, never all at once with Promise.all for rows a user gives, which sends every request together; await Promise.all(items.map(call)) only for a few calls that may run together.",
  "eslint(no-continue)":
    "filter the items first, as rows.filter(isValid), or put the rest of the loop's body in an if block.",
  "promise(prefer-await-to-callbacks)":
    "await the promise in an async function, or pass .catch a function by name, as refetch().catch(reportError), since an event handler starts async work only that way.",
  "react(jsx-filename-extension)":
    "rename the file to .ts, since it holds no JSX, and change the imports that name it; a *.browser.test.tsx may keep its name.",
  "typescript(no-unnecessary-type-assertion)":
    "remove the `as` or `!`: the value already has the type it asserts.",
  "typescript(strict-boolean-expressions)":
    'compare the value with what it must not be, as value !== undefined, text !== "" or count > 0; a value typed any needs its type first.',
  "unicorn(no-array-reduce)":
    "add up a total with sumPrecise from @basis/ui/numbers, group with Object.groupBy, or build the result in a for...of loop.",
  "unicorn(no-await-expression-member)":
    "await into a const first, then read it, as const row = await screen.findByRole(...) and then row.textContent, or const answer = await book(trade) and then answer.data.",
  "unicorn(no-useless-undefined)":
    "leave the undefined out: useState<Trade>() starts a state empty, return; returns nothing, and an argument a function may go without is left off; a Zod schema's .catch(undefined) is safeParse(value).data, which is undefined when the value does not parse.",
  "unicorn(prefer-top-level-await)":
    "for a Zod schema's .catch at a module's top level, which the rule takes for a promise's, read the value with safeParse instead, as validateSearch: (search) => ({ page: pageNumber.safeParse(search[\"page\"]).data }); for a promise, await it.",
};

/** The rules that report a value TypeScript could not type, `error` or `any`. */
const unsafeRules = new Set(
  [
    "no-unsafe-argument",
    "no-unsafe-assignment",
    "no-unsafe-call",
    "no-unsafe-member-access",
    "no-unsafe-return",
  ].map((rule) => `typescript(${rule})`),
);

/** A message about a value typed `error`, which a type error elsewhere left, in each form the rules write it:
 * "an `error` typed value", "a(n) `error` type typed value", "an error typed value", "of type error". */
const errorTyped = /`error`|\berror typed\b|\btype error\b/u;

const afterTypeError =
  "its type is `error`, which a type error left: fix the TS error the types stage reports in this file first, such as a name an import no longer finds, and this line goes with it.";
const untyped =
  "give the value a type: annotate the helper's parameter or variable that holds it with the type its source declares, as HTMLElement for an element a query found or the client's type for an answer, and parse data of unknown shape with a zod schema; never cast.";

/** The preset's own fix for a stock rule's diagnostic, or `undefined` for a rule it has none for. */
function ownFix(code: string, message: string): string | undefined {
  if (unsafeRules.has(code)) {
    return errorTyped.test(message) ? afterTypeError : untyped;
  }
  return ownFixes[code];
}

export { ownFix };
