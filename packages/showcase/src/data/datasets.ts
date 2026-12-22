/* The API's datasets, each loaded into the page's engine by name from its route, streamed as it arrives, so a table of
 * 1,000,000 rows shows its first rows long before its last. Pages that show the same dataset share one load. */

import type { Dataset, SourceContext } from "@basis/ui/analytics";
import { useDataset } from "@basis/ui/analytics";
import { arrowResponse } from "@basis/ui";

import {
  getAttributionUrl,
  getBondsUrl,
  getCurvesUrl,
  getPositionsUrl,
  getTradesUrl,
} from "#api/client.ts";

import type { AttributionRow, BondRow, CurveRow, Position, Trade } from "./rows.ts";

async function trades(load: SourceContext): Promise<Response> {
  return arrowResponse(getTradesUrl(), load);
}
async function positions(load: SourceContext): Promise<Response> {
  return arrowResponse(getPositionsUrl(), load);
}
async function bonds(load: SourceContext): Promise<Response> {
  return arrowResponse(getBondsUrl(), load);
}
async function attribution(load: SourceContext): Promise<Response> {
  return arrowResponse(getAttributionUrl(), load);
}
async function curves(load: SourceContext): Promise<Response> {
  return arrowResponse(getCurvesUrl(), load);
}

function useTrades(): Dataset<Trade> {
  return useDataset<Trade>("trades", trades, { primaryKey: "trade_id" });
}
function usePositions(): Dataset<Position> {
  return useDataset<Position>("positions", positions, { primaryKey: "position_id" });
}
function useBonds(): Dataset<BondRow> {
  return useDataset<BondRow>("bonds", bonds, { primaryKey: "cusip" });
}
function useAttribution(): Dataset<AttributionRow> {
  return useDataset<AttributionRow>("attribution", attribution);
}
function useCurves(): Dataset<CurveRow> {
  return useDataset<CurveRow>("curves", curves);
}

export { useAttribution, useBonds, useCurves, usePositions, useTrades };
