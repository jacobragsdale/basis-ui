/* Where the desks' exposure is: the market value of their positions by desk and by sector, the engine summing the
 * positions dataset, each figure a link to the positions behind it. */

import { ParallaxProvider, useView } from "@basis/ui/analytics";
import type { FrameData, LayoutFor } from "@basis/ui/analytics";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Money,
  Page,
  Skeleton,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@basis/ui";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { usePositions } from "./position.ts";
import type { Position } from "./position.ts";

const byDeskAndSector: LayoutFor<Position> = {
  expand_depth: 2,
  group_by: ["desk", "sector"],
  measures: [{ aggregate: "sum", column: "market_value" }],
};

const allSectors = "All sectors";

/** Each figure, by its desk and sector, the desk's own under `allSectors`; every desk's under the desk "". */
interface Exposure {
  readonly desks: readonly string[];
  readonly sectors: readonly string[];
  readonly value: (desk: string, sector: string) => number | undefined;
}

function cellValue(frame: FrameData, row: number): number | undefined {
  const cell = frame.columns[0]?.value(row);
  return cell?.kind === "number" ? cell.value : undefined;
}

/** A row of a frame of `byDeskAndSector`: the total at depth 0, a desk at 1, a sector under its desk at 2. */
interface GroupRow {
  readonly depth: number;
  readonly label: string;
  readonly value: number | undefined;
}

function groupRows(frame: FrameData): readonly GroupRow[] {
  const { tree } = frame;
  return Array.from({ length: frame.rowCount }, (_unused, row) => ({
    depth: tree?.depth(row) ?? 0,
    label: tree?.label(row) ?? "",
    value: cellValue(frame, row),
  }));
}

/** The figures a frame of `byDeskAndSector` holds: a total row, then each desk's row with its sectors' under it. */
function exposureOf(frame: FrameData): Exposure {
  const rows = groupRows(frame);
  const values = new Map<string, number | undefined>();
  let desk = "";
  for (const row of rows) {
    if (row.depth < 2) {
      desk = row.depth === 1 ? row.label : "";
    }
    values.set(`${desk}\n${row.depth === 2 ? row.label : allSectors}`, row.value);
  }
  return {
    desks: rows.filter((row) => row.depth === 1).map((row) => row.label),
    sectors: [...new Set(rows.filter((row) => row.depth === 2).map((row) => row.label))].toSorted(),
    value: (row, sector) => values.get(`${row}\n${sector}`),
  };
}

function Figure(props: {
  readonly desk: string;
  readonly sector: string;
  readonly value: number | undefined;
}): ReactElement {
  const { desk, sector, value } = props;
  const search = {
    ...(desk === "" ? {} : { desk }),
    ...(sector === allSectors ? {} : { sector }),
  };
  const behind = [
    desk === "" ? "every desk" : desk,
    sector === allSectors ? "every sector" : sector,
  ].join(", ");
  return value === undefined ? (
    <span>-</span>
  ) : (
    <Link to="/risk/positions" search={search} title={`Positions behind ${behind}`}>
      <Money value={value} decimals={0} />
    </Link>
  );
}

function ExposureTable({ exposure }: { readonly exposure: Exposure }): ReactElement {
  const columns = [...exposure.sectors, allSectors];
  return (
    <Table>
      <TableCaption>
        Market value by desk and sector, in dollars. Each figure opens the positions behind it.
      </TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Desk</TableHead>
          {columns.map((sector) => (
            <TableHead key={sector} scope="col">
              {sector}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {[...exposure.desks, ""].map((desk) => (
          <TableRow key={desk}>
            <TableHead scope="row">{desk === "" ? "All desks" : desk}</TableHead>
            {columns.map((sector) => (
              <TableCell key={sector} variant="numeric">
                <Figure desk={desk} sector={sector} value={exposure.value(desk, sector)} />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Exposures(): ReactElement {
  const positions = usePositions();
  const view = useView(positions, byDeskAndSector);
  if (view.error !== null) {
    return (
      <Alert variant="destructive">
        <AlertTitle>The positions did not load</AlertTitle>
        <AlertDescription>{view.error}</AlertDescription>
      </Alert>
    );
  }
  return view.frame === null ? (
    <Skeleton className="h-48 w-full" />
  ) : (
    <ExposureTable exposure={exposureOf(view.frame)} />
  );
}

function RiskPage(): ReactElement {
  return (
    <Page
      title="Desk risk"
      description="Where the desks' exposure is: the market value of their positions at the close."
    >
      <ParallaxProvider prewarm>
        <Exposures />
      </ParallaxProvider>
    </Page>
  );
}

export { RiskPage };
