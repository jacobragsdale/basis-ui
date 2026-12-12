/* The positions behind one of the risk page's figures: the positions dataset on parallax's grid, filtered to the
 * figure's desk and sector, which the address holds, with their count and market value in its totals row. */

import { Grid, ParallaxProvider } from "@basis/ui/analytics";
import type { LayoutFor } from "@basis/ui/analytics";
import { Page } from "@basis/ui";
import { getRouteApi } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { usePositions } from "./position.ts";
import type { Position } from "./position.ts";

const route = getRouteApi("/risk/positions");

function layoutFor(desk: string | undefined, sector: string | undefined): LayoutFor<Position> {
  return {
    filters: [
      ...(desk === undefined ? [] : [{ column: "desk", op: "eq", value: desk } as const]),
      ...(sector === undefined ? [] : [{ column: "sector", op: "eq", value: sector } as const]),
    ],
    sort: [{ column: "market_value", descending: true }],
    totals: [{ aggregate: "sum", column: "market_value" }],
  };
}

function PositionsGrid(props: {
  readonly desk: string | undefined;
  readonly sector: string | undefined;
}): ReactElement {
  const positions = usePositions();
  return (
    <Grid dataset={positions} layout={layoutFor(props.desk, props.sector)} label="Positions" />
  );
}

function RiskPositionsPage(): ReactElement {
  const { desk, sector } = route.useSearch();
  const behind = [desk ?? "Every desk", sector ?? "every sector"].join(", ");
  return (
    <Page title="Positions" description={`The positions behind ${behind}.`} layout="fill">
      <ParallaxProvider prewarm>
        <PositionsGrid desk={desk} sector={sector} />
      </ParallaxProvider>
    </Page>
  );
}

export { RiskPositionsPage };
