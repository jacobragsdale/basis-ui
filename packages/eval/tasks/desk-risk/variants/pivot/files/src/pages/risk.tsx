/* Where the desks' exposure is, as a pivot: the market value of their positions with a row for each desk and a column
 * for each sector, the engine summing the positions dataset. A double click on a value, or Enter on it where parallax
 * takes Enter there, opens the positions behind it in a grid below the pivot, which says how many rows it holds. */

import { ParallaxProvider, Pivot } from "@basis/ui/analytics";
import type { LayoutFor } from "@basis/ui/analytics";
import { Page } from "@basis/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { usePositions } from "./position.ts";
import type { Position } from "./position.ts";

const byDeskAndSector: LayoutFor<Position> = {
  group_by: ["desk"],
  measures: [{ aggregate: "sum", column: "market_value" }],
  split_by: ["sector"],
};

function Exposures(): ReactElement {
  const positions = usePositions();
  const [layout, setLayout] = useState<LayoutFor<Position>>(byDeskAndSector);
  return (
    <Pivot
      dataset={positions}
      layout={layout}
      onLayoutChange={setLayout}
      defaultSettingsOpen={false}
      label="Market value by desk and sector"
    />
  );
}

function RiskPage(): ReactElement {
  return (
    <Page
      title="Desk risk"
      description="Where the desks' exposure is: the market value of their positions at the close. Double-click a figure for the positions behind it."
      layout="fill"
    >
      <ParallaxProvider prewarm>
        <Exposures />
      </ParallaxProvider>
    </Page>
  );
}

export { RiskPage };
