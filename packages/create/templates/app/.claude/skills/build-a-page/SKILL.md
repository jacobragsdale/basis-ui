---
metadata:
  basis-ui: "managed by basis-ui: `vp run sync` rewrites it"
name: build-a-page
description: "Build a page of this app from an operation in the API's document: a table of what a GET lists, a page of one record, or a form for a body an operation takes. Use when asked for a new page, screen, form or view over the API, before writing one by hand."
---

# Building a page from an operation

A page starts from the operation that serves it, never from a blank file: the scaffold writes the route, the page, its
test and a fixture, all of which pass the app's checks as written, but for one that is the app's to decide: a new
route has no budget, and when its page weighs more than the app's largest, `vp run verify` prints the line to add to
`vite.config.ts`.

```sh
vp run new table positions --operation list_positions   # a DataTable of the rows a GET answers
vp run new page bond --operation bond --path '/bonds/$cusip'   # a card of the fields a GET answers, at the route given
vp run new form new-trade --operation book_trade        # a form for the body an operation takes
vp run fixtures new book_trade --status 422             # an error's body, for the form's error path
vp run fixtures check                                   # every fixture against openapi.json
```

It prints what to run next. The route is `/NAME` with a segment for each path parameter unless `--path` gives
another, quoted for the shell as `--path '/bonds/$cusip'`, and it opens at a committed fixture of the operation's success where there is one, which it then writes no
placeholder beside. A route the sidebar lists gets a plain icon of its kind (`TableIcon`, `InfoIcon`,
`SquarePenIcon`) to replace with one from `vp run docs icons`. A form's test sends on the success and finds the API's
422 on the refusal's handler; a rate field takes `rateSuffixes`, typed `4.25%`. An operation the document lacks fails
with the closest ids it has. `vp run docs api`
lists the operations, and `vp run docs api/ID` prints one's parameters, body and responses, with the client's hook
and mock handler for it, so the document is never read by hand.

## Then make it the page asked for

Look a component up before using it: `vp run docs Select` prints its purpose, props and an example, and `vp run docs
--search "date range"` finds one by purpose; `vp run docs icons` lists the icons a route's `staticData` takes. The
page is a `Page` with its title and actions. Reach for these first:

| For                             | Use                                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| A dashboard's figures           | `StatCard`, `Sparkline`                                                                                                        |
| Filters kept in the address     | `defineFilters`, `useFilters`, `FilterBar`, `filterRows`                                                                       |
| Named views a user saves        | `SavedViews` with `browserViewStore` or `apiViewStore`                                                                         |
| A few hundred rows with links   | `DataTable`, with `HeatCell` or `CellBar` in its cells; more rows: `show-data`                                                 |
| A record's facts                | `DescriptionList`, `Card`                                                                                                      |
| A form                          | `FormTextField`, `FormAmountField`, `FormDateField`, `FormSelectField`, `FormCheckboxField`, `submitTo`, `UnsavedChangesGuard` |
| Dates, months, ranges           | `DatePicker`, `AsOfDatePicker`, `MonthPicker`, `DateRangePicker`                                                               |
| Choosing                        | `Select`, `MultiSelect`, `Combobox`, `TreeSelect`, `EntityPicker`, `SecurityPicker`                                            |
| Numbers                         | `Num`, `Money`, `Pct`, `Bps`, `Price32`, `AmountInput`, `NumberField`                                                          |
| An action that cannot be undone | `TypedConfirmDialog`                                                                                                           |

- Data comes from the generated client in `src/api/client.ts`: its hooks for queries and mutations. Never `fetch`.
- A component's look is its `variant` and `size`; `className` only places it. Colours are the theme's tokens.
- A component renders as another element through `render`, as `<DialogTrigger render={<Button />}>`, never `asChild`.
- Write React 19, which the React Compiler memoises: `ref` is a prop, `use(Ctx)` reads a context and `<Ctx value={...}>`
  provides it. Never `forwardRef`, `memo`, `useMemo`, `useCallback`, `useContext`, `<Ctx.Provider>` or React imported
  whole; a value made once for the component's life is `const [value] = useState(() => init())`.
- A number is shown by a number component, never by `toFixed`.
- A form field the schema lets be empty says so as the schema does: `optional` for `.optional()`, which holds
  `undefined`, and `nullable` for `.nullable()` or `.nullish()`, which holds `null`; start its default value there.
  The field's type asks for the prop, so `tsc` names a field that lacks it.
- A form's failure shows in `ErrorAlert` above its button, the API's words as it wrote them. A refusal the page can
  answer gets the alert's `action`, `{ label, onClick }`, never an alert built by hand: a 409 for a record changed
  since the form opened is `isApiError(error, httpStatus.conflict)`, and its action, "Load the latest version", loads
  the record and resets the form to it, the version among the form's values (`vp run docs ui/building-a-form/a-stale-version`). Name
  a status from `httpStatus`, never as a number.
- A request per row, such as booking each row of a `FileImport` or cancelling each selected trade, goes through
  `eachLimited(rows, 1, run)` from `@basis/ui/utils`, never an `await` in a loop or `Promise.all` of every row; tell
  the user which succeeded and which the API refused, with `describeError(result.error)` for each refusal.
- A CUSIP, ISIN or SEDOL in a schema is `cusipSchema()`, `isinSchema()` or `sedolSchema()` from
  `@basis/ui/securities`, which refuse with the check's reason. A `FormEntityField` whose API refuses a short search
  takes `minLength`.
- A column that holds an identifier, such as a CUSIP or an id, takes `identifier: true`, so it sorts as it reads.

## Before saying it is done

Run `vp run verify` (the `verify-the-app` skill), which formats the files first, so no `vp check --fix` is needed, then
look at the page with `vp run shot /ROUTE` (the `drive-the-app` skill), which starts and stops its own `vp dev`, in both
modes if colours changed.
