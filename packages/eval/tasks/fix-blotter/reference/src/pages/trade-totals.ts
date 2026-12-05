/* Each desk's net face over a set of trades: what it bought less what it sold, summed exactly. */

import { sumPrecise } from "@basis/ui/numbers";

import type { Desk, Trade } from "#api/client.ts";

const desks: readonly Desk[] = ["Rates", "Credit", "Munis", "Agency"];

/** A desk's net face, in dollars. */
interface DeskNet {
  readonly desk: Desk;
  readonly net: number;
}

/** Each desk's net face over `trades`, in the desks' order. */
function netFaceByDesk(trades: readonly Trade[]): readonly DeskNet[] {
  return desks.map((desk) => ({
    desk,
    net: sumPrecise(
      trades
        .filter((trade) => trade.desk === desk)
        .map((trade) => (trade.side === "Sell" ? -trade.face : trade.face)),
    ),
  }));
}

export { netFaceByDesk };
export type { DeskNet };
