/* The blotter that the workbench page's MasterDetail shows: a desk's trades beside the one its address selects, the
 * detail putting the family together, a SectionHeader with the trade's CUSIP and a CopyButton, a MetricStrip of its
 * figures, and its Timeline. */

import {
  CopyButton,
  MasterDetail,
  MasterDetailItem,
  MasterDetailList,
  MetricStrip,
  Money,
  Num,
  Pct,
  SectionHeader,
  StatusDot,
  Timeline,
  useMasterDetailSelection,
} from "@basis/ui";
import type { ReactElement } from "react";

import { statusLook, trades } from "./fixtures.ts";
import type { Trade } from "./fixtures.ts";
import { eventsOf } from "./samples.tsx";

/** The selected trade's detail: its header, figures and history. */
function TradeDetail({ trade }: { readonly trade: Trade }): ReactElement {
  return (
    <div className="flex flex-col gap-5 p-4">
      <SectionHeader
        level="h3"
        title={trade.issuer}
        description={
          <span className="flex items-center gap-1">
            {trade.id} · CUSIP {trade.cusip}
            <CopyButton value={trade.cusip} label="Copy CUSIP" />
          </span>
        }
        actions={
          <StatusDot variant={statusLook[trade.status].variant}>
            {statusLook[trade.status].label}
          </StatusDot>
        }
      />
      <MetricStrip
        size="sm"
        metrics={[
          { label: "Par", value: <Money value={trade.par} abbreviate="M" /> },
          { label: "Price", value: <Num value={trade.price} decimals={3} /> },
          { label: "Yield", value: <Pct value={trade.yield} decimals={3} /> },
        ]}
      />
      <Timeline aria-label={`${trade.id} history`} events={eventsOf(trade)} />
    </div>
  );
}

/** The blotter: the trades to select from beside the one the address selects. */
function Blotter(): ReactElement {
  const { selected, select } = useMasterDetailSelection();
  const trade = trades.find((each) => each.id === selected);
  return (
    <MasterDetail
      listLabel="Trades"
      detailLabel="Trade details"
      handleLabel="Resize the trade list"
      list={
        <MasterDetailList>
          {trades.map((each) => (
            <MasterDetailItem
              key={each.id}
              selected={each.id === selected}
              onClick={() => {
                select(each.id);
              }}
            >
              <span className="flex items-center justify-between gap-2 font-medium">
                {each.id}
                <StatusDot
                  variant={statusLook[each.status].variant}
                  aria-label={statusLook[each.status].label}
                />
              </span>
              <span className="text-xs text-muted-foreground">
                {each.side} · {each.issuer}
              </span>
            </MasterDetailItem>
          ))}
        </MasterDetailList>
      }
      detail={trade === undefined ? null : <TradeDetail trade={trade} />}
    />
  );
}

export { Blotter };
