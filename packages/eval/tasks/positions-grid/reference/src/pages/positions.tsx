/* Every position the desks hold, on parallax's grid, grouped by desk with the market value totalled. */

import { Grid, ParallaxProvider, useDataset } from "@basis/ui/analytics";
import type { LayoutFor } from "@basis/ui/analytics";
import { Page, arrowResponse } from "@basis/ui";
import type { ReactElement } from "react";

import { getPositionsUrl } from "#api/client.ts";

/** A position, as the positions dataset's columns hold it. */
interface Position {
  readonly position_id: number;
  readonly desk: string;
  readonly cusip: string;
  readonly issuer: string;
  readonly sector: string;
  readonly face: number;
  readonly price: number;
  readonly market_value: number;
  readonly pnl_day: number;
}

const byDesk: LayoutFor<Position> = {
  detail: true,
  group_by: ["desk"],
  totals: [{ aggregate: "sum", column: "market_value" }],
};

function PositionsGrid(): ReactElement {
  const positions = useDataset<Position>(
    "positions",
    async ({ signal }) => arrowResponse(getPositionsUrl(), { signal }),
    { primaryKey: "position_id" },
  );
  return <Grid dataset={positions} layout={byDesk} label="Positions" />;
}

function PositionsPage(): ReactElement {
  return (
    <Page title="Positions" description="Every position the desks hold at the close." layout="fill">
      <ParallaxProvider prewarm>
        <PositionsGrid />
      </ParallaxProvider>
    </Page>
  );
}

export { PositionsPage };
