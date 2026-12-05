/* The scenes control-names.test.tsx renders the data components in, to find each control their docs name: DataTable,
 * FilterBar, FileImport and the pickers, with what fills each `{brace}` of the names and what a user does first; and
 * the scene's shape, which control-scenes.tsx's overlays and fields share. */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ReactElement } from "react";
import { vi } from "vite-plus/test";
import { z } from "zod";

import {
  DataTable,
  EntityPicker,
  Field,
  FieldLabel,
  FileImport,
  FilterBar,
  SecurityPicker,
  defineFilters,
} from "#index.ts";
import type { FilterState } from "#index.ts";
import { workbookFile } from "#testing/workbook-file.ts";

/** A handler a scene has to give and has no use for. */
const ignore = vi.fn<() => void>();

type User = ReturnType<typeof userEvent.setup>;

/** One render of a component that shows some of its controls: what fills each `{brace}` of their names, and what a
 * user does before they show. A value may be several, each tried. */
interface Scene {
  readonly values: Readonly<Record<string, string | readonly string[]>>;
  readonly view: () => ReactElement;
  readonly steps?: (user: User) => Promise<void>;
}

interface Trade {
  readonly id: string;
  readonly desk: string;
}

const trades: readonly Trade[] = [
  { desk: "Rates", id: "1001" },
  { desk: "Credit", id: "1002" },
  { desk: "Rates", id: "1003" },
];

const tradeColumns = [
  { header: "Trade", id: "id", value: (row: Trade): string => row.id },
  { header: "Desk", id: "desk", value: (row: Trade): string => row.desk },
];

function tradesTable(pageSize?: number): ReactElement {
  return (
    <DataTable
      label="Trades"
      data={trades}
      columns={tradeColumns}
      getRowId={(row) => row.id}
      selectable
      selectionActions={() => [{ label: "Approve", onSelect: ignore }]}
      rowActions={() => [{ label: "Cancel trade", onSelect: ignore }]}
      {...(pageSize === undefined ? {} : { pageSize })}
    />
  );
}

const filters = defineFilters({
  desk: {
    kind: "choice",
    label: "Desk",
    options: [
      { label: "Rates", value: "rates" },
      { label: "Credit", value: "credit" },
    ],
  },
  issuer: { kind: "text", label: "Issuer" },
  par: { kind: "numberRange", label: "Par" },
});

/** The filters' state as `useFilters` gives it, with the desk filter active. */
const filterState: FilterState<typeof filters> = {
  clear: ignore,
  clearAll: ignore,
  filters,
  set: ignore,
  setAll: ignore,
  values: { desk: "rates" },
};

const positionRow = z.object({
  cusip: z.string(),
  par: z.coerce.number().positive("Par must be more than zero."),
});

function positionsImport(): ReactElement {
  return (
    <FileImport
      schema={positionRow}
      headers={{ cusip: "CUSIP", par: "Par" }}
      onImport={async () => {
        await Promise.resolve();
      }}
    />
  );
}

async function upload(user: User, file: File): Promise<void> {
  await user.upload(screen.getByLabelText("CSV or Excel file"), file);
  await screen.findByRole("button", { name: /^(?:Import|Choose another)/u }).catch(ignore);
}

interface Issuer {
  readonly id: string;
  readonly name: string;
}

/** The par of the workbook's one position. */
const par = 5_000_000;

const issuers: readonly Issuer[] = [{ id: "ust", name: "US Treasury" }];

/** A picker searches through TanStack Query, as in an app, whose BasisApp holds the client. */
function withQueries(picker: ReactElement): ReactElement {
  return <QueryClientProvider client={new QueryClient()}>{picker}</QueryClientProvider>;
}

function issuerPicker(): ReactElement {
  return withQueries(
    <Field>
      <FieldLabel htmlFor="issuer">Issuer</FieldLabel>
      <EntityPicker
        id="issuer"
        minLength={2}
        search={async () => Promise.resolve(issuers)}
        itemKey={(issuer) => issuer.id}
        itemLabel={(issuer) => issuer.name}
        onValueChange={ignore}
      />
    </Field>,
  );
}

function securityPicker(): ReactElement {
  return withQueries(
    <Field>
      <FieldLabel htmlFor="security">Security</FieldLabel>
      <SecurityPicker
        id="security"
        search={async () => Promise.resolve([{ cusip: "91282CJL6", name: "UST 4.5% 2033" }])}
        itemKey={(security) => security.cusip}
        itemLabel={(security) => security.name}
        onValueChange={ignore}
      />
    </Field>,
  );
}

/** Opens a picker and types into it. */
async function typeInto(user: User, label: string, text: string): Promise<void> {
  await user.click(screen.getByRole("combobox", { name: label }));
  await user.keyboard(text);
}

const dataScenes: Readonly<Record<string, readonly Scene[]>> = {
  DataTable: [
    {
      steps: async (user) => {
        await user.click(screen.getByRole("checkbox", { name: "Select 1001" }));
      },
      values: {
        action: "Approve",
        header: "Desk",
        label: "Trades",
        rowLabel: "1001",
        rows: "3",
        selected: "1",
        shown: "3",
      },
      view: () => tradesTable(),
    },
    {
      values: { first: "1", label: "Trades", last: "2", rows: "3" },
      view: () => tradesTable(2),
    },
  ],
  EntityPicker: [
    {
      steps: async (user) => {
        await typeInto(user, "Issuer", "U");
      },
      values: { hint: "Type at least 2 characters to search.", label: "Issuer" },
      view: issuerPicker,
    },
    {
      steps: async (user) => {
        await typeInto(user, "Issuer", "US");
        await screen.findByRole("option", { name: "US Treasury" });
      },
      values: { itemLabel: "US Treasury" },
      view: issuerPicker,
    },
    {
      steps: async (user) => {
        await typeInto(user, "Issuer", "US");
        await user.click(await screen.findByRole("option", { name: "US Treasury" }));
      },
      values: {},
      view: issuerPicker,
    },
  ],
  FileImport: [
    {
      steps: async (user) => {
        await upload(
          user,
          new File(["CUSIP,Par\n91282CJL6,5000000\n912810TV0,-1\n"], "trades.csv"),
        );
      },
      values: {
        file: "trades.csv",
        refused: "1",
        rows: "2 rows",
        valid: "1",
        validRows: "1 row",
      },
      view: positionsImport,
    },
    {
      steps: async (user) => {
        const sheet = [
          ["CUSIP", "Par"],
          ["91282CJL6", par],
        ];
        await upload(user, await workbookFile({ Monday: sheet, Tuesday: sheet }));
      },
      values: {},
      view: positionsImport,
    },
    {
      steps: async () => {
        const user = userEvent.setup({ applyAccept: false });
        await user.upload(
          screen.getByLabelText("CSV or Excel file"),
          new File(["old"], "positions.xls"),
        );
        await screen.findByRole("alert");
      },
      values: {},
      view: positionsImport,
    },
  ],
  FilterBar: [
    {
      // A range's control loads after the bar shows, so the scene waits for it.
      steps: async () => {
        await screen.findByRole("group", { name: "Par" });
      },
      values: { count: "12", filterLabel: ["Issuer", "Desk", "Par"], label: "Filters" },
      view: () => <FilterBar filters={filterState} resultCount={12} />,
    },
  ],
  SecurityPicker: [
    {
      steps: async (user) => {
        await typeInto(user, "Security", "9");
      },
      values: { hint: "Type a CUSIP, an ISIN, or a SEDOL.", label: "Security" },
      view: securityPicker,
    },
    {
      steps: async (user) => {
        await typeInto(user, "Security", "91282CJL6");
        await screen.findByRole("option", { name: "UST 4.5% 2033" });
      },
      values: { itemLabel: "UST 4.5% 2033" },
      view: securityPicker,
    },
  ],
};

export { dataScenes, ignore, typeInto };
export type { Scene, User };
