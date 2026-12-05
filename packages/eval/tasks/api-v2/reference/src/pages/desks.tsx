/* The trading desks, each with its head, how many traders it has, and the most face it may hold. */

import { DataTable, Page, useTelemetry } from "@basis/ui";
import type { DataTableColumn } from "@basis/ui";
import type { ReactElement } from "react";

import { displayFormats, useListDesks } from "#api/client.ts";
import type { DeskSummary } from "#api/client.ts";

const columns: readonly DataTableColumn<DeskSummary>[] = [
  { header: "Desk", id: "desk", value: (row) => row.desk },
  {
    header: "Head of desk",
    id: "head",
    value: (row) => `${row.head_first_name} ${row.head_last_name}`,
  },
  { header: "Traders", id: "traders", value: (row) => row.traders, variant: "numeric" },
  {
    format: displayFormats.DeskSummary.limit,
    header: "Limit",
    id: "limit",
    value: (row) => row.limit,
    variant: "numeric",
  },
];

function DesksPage(): ReactElement {
  const desks = useListDesks();
  const telemetry = useTelemetry();
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "desks" });
  };
  return (
    <Page title="Desks" description="Each desk, its head and the most face it may hold.">
      <DataTable
        label="Desks"
        columns={columns}
        data={desks.data?.data}
        getRowId={(row) => row.desk}
        loading={desks.isPending}
        error={desks.error}
        onRetry={() => {
          desks.refetch().catch(report);
        }}
      />
    </Page>
  );
}

export { DesksPage };
