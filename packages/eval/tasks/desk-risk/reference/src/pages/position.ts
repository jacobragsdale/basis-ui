/* A position, as the positions dataset's columns hold it, and the dataset as each page loads it: the same name, so the
 * risk page and the positions behind one of its figures share one load. */

import { useDataset } from "@basis/ui/analytics";
import type { Dataset } from "@basis/ui/analytics";
import { arrowResponse } from "@basis/ui";

import { getPositionsUrl } from "#api/client.ts";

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

function usePositions(): Dataset<Position> {
  return useDataset<Position>(
    "positions",
    async ({ signal }) => arrowResponse(getPositionsUrl(), { signal }),
    { primaryKey: "position_id" },
  );
}

export { usePositions };
export type { Position };
